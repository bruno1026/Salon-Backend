import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { config } from '../config/env';
import { redis } from '../config/redis';
import { WhatsAppService } from './whatsappService';
import { AuditService } from './auditService';
import { RegisterDTO, VerifyAccountDTO, LoginDTO, Verify2FADTO, ForgotPasswordDTO, ResetPasswordDTO } from '../validations/authValidation';

export interface LoginResult {
  require2FA: boolean;
  tempToken?: string;
  user?: Partial<IUser>;
  accessToken?: string;
  refreshToken?: string;
}

export class AuthService {
  /**
   * Registro de nuevos usuarios (clientes o staff)
   */
  static async register(dto: RegisterDTO): Promise<{ user: IUser; requireVerification: boolean }> {
    const existingEmail = await User.findOne({ email: dto.email });
    if (existingEmail) {
      throw new Error('El correo electrónico ya se encuentra registrado');
    }

    const existingPhone = await User.findOne({ phone: dto.phone });
    if (existingPhone) {
      throw new Error('El número telefónico ya se encuentra registrado');
    }

    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(dto.password, saltRounds);

    const isCustomer = (dto.role || 'user') === 'user';

    const user = await User.create({
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      password: hashedPassword,
      role: dto.role || 'user',
      twoFactorEnabled: isCustomer,
      twoFactorMethod: 'whatsapp',
      verified: !isCustomer, // Clientes deben verificar su teléfono vía OTP
    });

    if (isCustomer) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      await redis.setex(`verify:otp:${dto.phone}`, 600, otpCode);
      await WhatsAppService.sendOTP(dto.phone, otpCode);
    }

    await AuditService.record({
      userId: user._id.toString(),
      action: 'user_created',
      module: 'auth',
      severity: 'success',
      metadata: { role: user.role, email: user.email, verified: user.verified },
    });

    return { user, requireVerification: isCustomer };
  }

  /**
   * Verifica la cuenta de un usuario recién registrado
   */
  static async verifyAccount(dto: VerifyAccountDTO): Promise<{ message: string }> {
    const cachedCode = await redis.get(`verify:otp:${dto.phone}`);
    if (!cachedCode || cachedCode !== dto.otp) {
      throw new Error('Código OTP de verificación inválido o expirado.');
    }

    const user = await User.findOne({ phone: dto.phone });
    if (!user) {
      throw new Error('Usuario no encontrado.');
    }

    user.verified = true;
    await user.save();
    await redis.del(`verify:otp:${dto.phone}`);

    await AuditService.record({
      userId: user._id.toString(),
      action: 'user_edited',
      module: 'auth',
      severity: 'success',
      metadata: { verified: true },
    });

    return { message: 'Cuenta verificada exitosamente. Ya puedes iniciar sesión.' };
  }

  /**
   * Login con lógica 2FA diferenciada por rol
   */
  static async login(dto: LoginDTO): Promise<LoginResult> {
    const escapedIdentifier = dto.identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({
      $or: [
        { email: dto.identifier.toLowerCase() },
        { phone: dto.identifier },
        { name: new RegExp('^' + escapedIdentifier + '$', 'i') },
      ],
    });

    if (!user) {
      throw new Error('Credenciales inválidas');
    }

    if (user.isActive === false) {
      throw new Error('Esta cuenta ha sido desactivada por el administrador.');
    }

    if (!user.verified) {
      throw new Error('Tu cuenta aún no ha sido verificada. Confirma el código OTP enviado a tu WhatsApp.');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      await AuditService.record({
        userId: user._id.toString(),
        action: 'login',
        module: 'auth',
        severity: 'warning',
        metadata: { reason: 'invalid_password', identifier: dto.identifier },
      });
      throw new Error('Credenciales inválidas');
    }

    // 2FA solo para rol 'user'
    if (user.role === 'user' && user.twoFactorEnabled) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const tempToken = jwt.sign(
        { userId: user._id.toString(), purpose: '2fa' },
        config.jwtSecret,
        { expiresIn: '5m' }
      );

      // Guardar OTP en Redis con TTL de 5 minutos
      await redis.setex(`2fa:otp:${tempToken}`, 300, JSON.stringify({ userId: user._id.toString(), code: otpCode }));

      // Enviar OTP vía WhatsApp Meta API
      await WhatsAppService.sendOTP(user.phone, otpCode);

      return {
        require2FA: true,
        tempToken,
      };
    }

    // Login directo para Admin / SuperAdmin (sin 2FA)
    return this.generateAuthTokens(user);
  }

  /**
   * Verifica OTP de 2FA para clientes
   */
  static async verify2FA(dto: Verify2FADTO): Promise<LoginResult> {
    const cachedData = await redis.get(`2fa:otp:${dto.tempToken}`);
    if (!cachedData) {
      throw new Error('Código OTP expirado o token inválido. Por favor solicita un nuevo código.');
    }

    const { userId, code } = JSON.parse(cachedData);
    if (code !== dto.otp) {
      throw new Error('Código OTP incorrecto.');
    }

    const user = await User.findById(userId);
    if (!user) {
      throw new Error('Usuario no encontrado.');
    }

    // Limpiar OTP consumido
    await redis.del(`2fa:otp:${dto.tempToken}`);

    return this.generateAuthTokens(user);
  }

  /**
   * Genera Access Token y Refresh Token para un usuario autenticado
   */
  private static async generateAuthTokens(user: IUser): Promise<LoginResult> {
    const userId = user._id.toString();

    const accessToken = jwt.sign(
      { userId, role: user.role },
      config.jwtSecret,
      { expiresIn: '15m' }
    );

    const refreshToken = jwt.sign(
      { userId, jti: `${Date.now()}_${Math.random().toString(36).substring(2, 9)}` },
      config.jwtRefreshSecret,
      { expiresIn: '7d' }
    );

    // Guardar refresh token en el modelo de usuario
    user.refreshTokens.push(refreshToken);
    await user.save();

    // Registrar sesión activa en Redis si está disponible
    if (redis.status === 'ready') {
      try {
        const sessionData = { userId, role: user.role, loginAt: new Date().toISOString() };
        await redis.setex(`session:${userId}:${refreshToken.slice(-10)}`, 7 * 24 * 60 * 60, JSON.stringify(sessionData));
      } catch (e) {
        // Ignorar si Redis no está disponible
      }
    }

    await AuditService.record({
      userId,
      action: 'login',
      module: 'auth',
      severity: 'success',
      metadata: { role: user.role },
    });

    const userObj = user.toObject();
    delete (userObj as any).password;
    delete (userObj as any).refreshTokens;

    return {
      require2FA: false,
      user: userObj,
      accessToken,
      refreshToken,
    };
  }

  /**
   * Refresca el Access Token usando un Refresh Token válido
   */
  static async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string }> {
    try {
      const decoded = jwt.verify(refreshToken, config.jwtRefreshSecret) as { userId: string };
      const user = await User.findById(decoded.userId);

      if (!user || !user.refreshTokens.includes(refreshToken)) {
        throw new Error('Refresh token inválido o revocado');
      }

      const accessToken = jwt.sign(
        { userId: user._id.toString(), role: user.role },
        config.jwtSecret,
        { expiresIn: '15m' }
      );

      return { accessToken };
    } catch (error) {
      throw new Error('Refresh token expirado o no válido');
    }
  }

  /**
   * Solicita código OTP para recuperar contraseña
   */
  static async requestPasswordReset(dto: ForgotPasswordDTO): Promise<{ message: string }> {
    const user = await User.findOne({
      $or: [{ email: dto.identifier.toLowerCase() }, { phone: dto.identifier }],
    });

    if (!user) {
      // Mensaje genérico por seguridad (evita la enumeración de usuarios)
      return { message: 'Si la cuenta existe, se ha enviado un código de verificación.' };
    }

    const attemptsKey = `reset:attempts:${user._id.toString()}`;
    const attempts = await redis.get(attemptsKey);
    if (attempts && parseInt(attempts, 10) >= 5) {
      throw new Error('Has superado el número máximo de intentos. Intenta en 15 minutos.');
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Guardar OTP en Redis con TTL de 10 minutos
    await redis.setex(`reset:otp:${otpCode}`, 600, JSON.stringify({ userId: user._id.toString(), phone: user.phone }));
    await redis.incr(attemptsKey);
    await redis.expire(attemptsKey, 900); // 15 min TTL para los intentos

    // Enviar vía WhatsApp o Email
    if (dto.channel === 'whatsapp') {
      await WhatsAppService.sendOTP(user.phone, otpCode);
    }

    return { message: 'Si la cuenta existe, se ha enviado un código de verificación.' };
  }

  /**
   * Confirma cambio de contraseña mediante OTP
   */
  static async confirmPasswordReset(dto: ResetPasswordDTO): Promise<{ message: string }> {
    const cachedData = await redis.get(`reset:otp:${dto.otp}`);
    if (!cachedData) {
      throw new Error('Código OTP inválido o expirado');
    }

    const { userId } = JSON.parse(cachedData);
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('Usuario no encontrado');
    }

    const saltRounds = 12;
    user.password = await bcrypt.hash(dto.newPassword, saltRounds);
    
    // Invalida todos los refresh tokens activos (desconecta todas las sesiones)
    user.refreshTokens = [];
    await user.save();

    // Limpiar claves de Redis
    await redis.del(`reset:otp:${dto.otp}`);

    await AuditService.record({
      userId: user._id.toString(),
      action: 'user_edited',
      module: 'auth',
      severity: 'info',
      metadata: { reason: 'password_reset_success' },
    });

    return { message: 'Contraseña actualizada exitosamente. Todas las sesiones activas han sido cerradas.' };
  }

  /**
   * Cierre de sesión (invalidación de refresh token y sesión en Redis)
   */
  static async logout(userId: string, refreshToken: string): Promise<void> {
    const user = await User.findById(userId);
    if (user) {
      user.refreshTokens = user.refreshTokens.filter((token) => token !== refreshToken);
      await user.save();
    }

    if (redis.status === 'ready') {
      try {
        await redis.del(`session:${userId}:${refreshToken.slice(-10)}`);
      } catch (e) {}
    }

    await AuditService.record({
      userId,
      action: 'logout',
      module: 'auth',
      severity: 'info',
    });
  }

  /**
   * Actualiza el perfil del usuario (nombre y avatar)
   */
  static async updateProfile(userId: string, data: { name?: string; avatar?: string }): Promise<Partial<IUser>> {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('Usuario no encontrado');
    }

    if (data.name) user.name = data.name.trim();
    if (data.avatar !== undefined) user.avatar = data.avatar;

    await user.save();

    await AuditService.record({
      userId,
      action: 'user_edited',
      module: 'auth',
      severity: 'info',
      metadata: { fieldsUpdated: Object.keys(data) },
    });

    const userObj = user.toObject();
    delete (userObj as any).password;
    delete (userObj as any).refreshTokens;
    return userObj;
  }

  /**
   * Cambia la contraseña del usuario desde el Perfil con sesión activa.
   * Valida la contraseña actual, aplica la regex de seguridad de 10+ caracteres,
   * invalida todas las OTRAS sesiones activas en Redis/MongoDB, y emite notificación de seguridad.
   */
  static async changePasswordFromProfile(
    userId: string,
    currentPass: string,
    newPass: string,
    currentRefreshToken?: string
  ): Promise<{ message: string }> {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('Usuario no encontrado');
    }

    // 1. Validar contraseña actual
    const isValidPassword = await bcrypt.compare(currentPass, user.password);
    if (!isValidPassword) {
      throw new Error('La contraseña actual es incorrecta');
    }

    // 2. Validar regex de nueva contraseña (mínimo 10 caracteres, mayúscula, minúscula, número y símbolo)
    const passRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{10,}$/;
    if (!passRegex.test(newPass)) {
      throw new Error(
        'La nueva contraseña no cumple con las políticas de seguridad (mínimo 10 caracteres, una mayúscula, una minúscula, un número y un carácter especial @$!%*?&)'
      );
    }

    // 3. Hashear e ingresar nueva contraseña
    user.password = await bcrypt.hash(newPass, 12);

    // 4. Invalidar todas las OTRAS sesiones activas (conservar únicamente el refreshToken actual si existe)
    if (currentRefreshToken) {
      user.refreshTokens = user.refreshTokens.filter((t) => t === currentRefreshToken);
    } else {
      user.refreshTokens = user.refreshTokens.slice(-1);
    }
    await user.save();

    // Limpiar sesiones en Redis de este usuario salvo la actual
    const sessionKeys = await redis.keys(`session:${userId}:*`);
    const currentKeySuffix = currentRefreshToken ? currentRefreshToken.slice(-10) : '';

    for (const key of sessionKeys) {
      if (!currentKeySuffix || !key.endsWith(currentKeySuffix)) {
        await redis.del(key);
      }
    }

    // 5. Emitir notificación de seguridad por Socket.io
    try {
      const { io } = await import('../index');
      io.emit('notification:new', {
        userId: user._id.toString(),
        type: 'security_alert',
        title: '🔒 Contraseña Actualizada',
        message: 'Tu contraseña ha sido cambiada exitosamente. Las demás sesiones activas han sido cerradas.',
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      // Ignorar si socket no listo
    }

    // 6. Auditoría
    await AuditService.record({
      userId: user._id.toString(),
      action: 'password_change',
      module: 'auth',
      severity: 'warning',
      metadata: { reason: 'profile_password_change_security' },
    });

    return { message: 'Contraseña cambiada exitosamente. Todas las demás sesiones activas han sido cerradas por seguridad.' };
  }
}
