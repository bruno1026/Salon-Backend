import { Schema, model, Document } from 'mongoose';

export interface IMediaItem {
  mediaUrl: string;
  mediaType: 'image' | 'video';
  eyebrowText?: string;
  heading?: string;
  order: number;
}

export interface ILandingContent extends Document {
  heroSlides: IMediaItem[];
  aboutText: string;
  statsYears: number;
  statsClients: number;
  workGallery: IMediaItem[];
  facilityGallery: IMediaItem[];
  whyChooseUsText: string;
  socialGridImages: IMediaItem[];
  address: string;
  hours: string;
  phones: string[];
  socialLinks: {
    instagram?: string;
    facebook?: string;
    tiktok?: string;
    youtube?: string;
    pinterest?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const MediaItemSchema = new Schema<IMediaItem>(
  {
    mediaUrl: { type: String, required: true },
    mediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    eyebrowText: { type: String },
    heading: { type: String },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const LandingContentSchema = new Schema<ILandingContent>(
  {
    heroSlides: [MediaItemSchema],
    aboutText: { type: String, default: 'Somos un estudio apasionado por realzar tu belleza única.' },
    statsYears: { type: Number, default: 10 },
    statsClients: { type: Number, default: 2500 },
    workGallery: [MediaItemSchema],
    facilityGallery: [MediaItemSchema],
    whyChooseUsText: { type: String, default: 'Personal altamente certificado, técnicas modernas y productos de alta gama.' },
    socialGridImages: [MediaItemSchema],
    address: { type: String, default: 'Av. Principal #123, Col. Centro' },
    hours: { type: String, default: 'Lun - Sáb: 9:00 AM - 8:00 PM' },
    phones: [{ type: String }],
    socialLinks: {
      instagram: { type: String, default: '' },
      facebook: { type: String, default: '' },
      tiktok: { type: String, default: '' },
      youtube: { type: String, default: '' },
      pinterest: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

export const LandingContent = model<ILandingContent>('LandingContent', LandingContentSchema);
