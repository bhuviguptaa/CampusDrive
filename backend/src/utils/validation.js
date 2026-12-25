import { z } from 'zod';

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email').max(200),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export const tenantSchema = z.object({
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(80),
});

export const invitationSchema = z.object({
  expiresInHours: z.coerce.number().int().min(1).max(720).default(168),
  maxUses: z.coerce.number().int().min(1).max(100).default(10),
});

export const acceptInvitationSchema = z.object({
  code: z.string().trim().min(4, 'Invitation code is required').max(64),
});

const ALLOWED_TYPES = new Map([
  ['pdf', 'application/pdf'],
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
]);

export const getExtension = (filename = '') => {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
};

export const validateFile = (file) => {
  if (!file) return { ok: false, message: 'Choose a file to upload' };
  const ext = getExtension(file.originalname);
  if (!ALLOWED_TYPES.has(ext)) {
    return { ok: false, message: 'Only PDF, PNG, JPG and DOCX files are allowed' };
  }

  const expectedMime = ALLOWED_TYPES.get(ext);
  const acceptedMimes = ext === 'docx'
    ? [expectedMime, 'application/octet-stream', 'application/zip']
    : [expectedMime];

  if (!acceptedMimes.includes(file.mimetype)) {
    return { ok: false, message: `The file content type does not match .${ext}` };
  }

  if (!hasValidSignature(file.buffer, ext)) {
    return { ok: false, message: 'The file content does not look like a valid file of this type' };
  }

  return { ok: true, ext, mime: expectedMime };
};

export const hasValidSignature = (buffer, ext) => {
  if (!buffer || buffer.length < 4) return false;
  if (ext === 'pdf') return buffer.subarray(0, 4).toString() === '%PDF';
  if (ext === 'png') return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (ext === 'jpg' || ext === 'jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === 'docx') return buffer[0] === 0x50 && buffer[1] === 0x4b;
  return false;
};

export const safeFileName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);

export const slugify = (value) => value
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 48) || 'workspace';

export const validate = (schema, data) => {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return { ok: false, details };
  }
  return { ok: true, data: result.data };
};
