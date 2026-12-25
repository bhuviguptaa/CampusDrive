import { describe, expect, it } from 'vitest';
import { fileKind, formatBytes, initials } from './format.js';

describe('formatBytes', () => {
  it('formats kilobytes and megabytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(15 * 1024 * 1024)).toBe('15.00 MB');
  });
});

describe('fileKind', () => {
  it('classifies supported files', () => {
    expect(fileKind('application/pdf')).toBe('pdf');
    expect(fileKind('image/png')).toBe('image');
    expect(fileKind('application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe('docx');
  });
});

describe('initials', () => {
  it('builds two letter initials', () => {
    expect(initials('Meera Member')).toBe('MM');
    expect(initials('')).toBe('CD');
  });
});
