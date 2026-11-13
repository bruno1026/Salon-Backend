const testLogin = async () => {
  try {
    const res = await fetch('http://127.0.0.1:3005/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'superadmin',
        password: 'superadmin123',
      }),
    });

    const data: any = await res.json();
    console.log('HTTP STATUS:', res.status);
    console.log('LOGIN SUCCESS! User:', data.user?.name, 'Email:', data.user?.email, 'Role:', data.user?.role);
  } catch (err: any) {
    console.error('LOGIN ERROR:', err.message);
  }
};

testLogin();
