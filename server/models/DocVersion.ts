import mongoose, { Schema, Document } from 'mongoose';
import type { JSONContent } from '@tiptap/core';

interface IDocVersion extends Document {
  documentId: mongoose.Types.ObjectId;
  orgId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  message: string;
  content: JSONContent;
  createdAt: Date;
}

const DocVersionSchema = new Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doc',
      required: true,
    },
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    message: {
      type: String,
      default: '',
    },
    content: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
DocVersionSchema.index({ documentId: 1, createdAt: -1 });
const DocVersion =
  mongoose.models.DocVersion ||
  mongoose.model<IDocVersion>('DocVersion', DocVersionSchema);

export default DocVersion;
