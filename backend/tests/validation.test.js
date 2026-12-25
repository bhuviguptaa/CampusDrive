import { describe, expect, it } from 'vitest';
import { getExtension, hasValidSignature, signupSchema, validateFile } from '../src/utils/validation.js';

const fileFor = (name, mimetype, buffer) => ({ originalname: name, mimetype, buffer, size: buffer.length });

describe('file validation', () => {
  it('accepts a valid PNG signature', () => {
    const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const result = validateFile(fileFor('poster.png', 'image/png', buffer));
    expect(result.ok).toBe(true);
    expect(result.mime).toBe('image/png');
  });

  it('accepts a valid DOCX zip signature', () => {
    const buffer = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
    const result = validateFile(fileFor('notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer));
    expect(result.ok).toBe(true);
  });

  it('rejects unsupported extensions', () => {
    const result = validateFile(fileFor('script.exe', 'application/octet-stream', Buffer.from('MZ')));
    expect(result.ok).toBe(false);
  });

  it('rejects a fake PDF', () => {
    const result = validateFile(fileFor('fake.pdf', 'application/pdf', Buffer.from('not a pdf')));
    expect(result.ok).toBe(false);
  });

  it('extracts extensions safely', () => {
    expect(getExtension('My.File.PDF')).toBe('pdf');
    expect(getExtension('noextension')).toBe('');
  });

  it('checks JPEG signatures', () => {
    expect(hasValidSignature(Buffer.from([0xff, 0xd8, 0xff, 0x00]), 'jpg')).toBe(true);
  });
});

describe('signup validation', () => {
  it('rejects short passwords', () => {
    const result = signupSchema.safeParse({ name: 'A', email: 'bad', password: '123' });
    expect(result.success).toBe(false);
  });

  it('accepts a normal signup', () => {
    const result = signupSchema.safeParse({
      name: 'Aarav Owner',
      email: 'owner@campusdrive.test',
      password: 'Password123!',
    });
    expect(result.success).toBe(true);
  });
});
