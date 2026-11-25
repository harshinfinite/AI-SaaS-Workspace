import z from 'zod';
export const versionMessageSchema = z.object({
  message: z.string().max(100).optional(),
});
