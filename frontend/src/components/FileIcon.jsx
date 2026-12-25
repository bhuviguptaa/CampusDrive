import { FileImage, FileText, FileType2, File } from 'lucide-react';
import { fileKind } from '../utils/format.js';

export default function FileIcon({ mime, size = 20 }) {
  const kind = fileKind(mime);
  const props = { size, strokeWidth: 1.8 };
  if (kind === 'pdf') return <FileText {...props} />;
  if (kind === 'image') return <FileImage {...props} />;
  if (kind === 'docx') return <FileType2 {...props} />;
  return <File {...props} />;
}

export function FileBadge({ mime }) {
  const kind = fileKind(mime);
  return <span className={`file-badge file-badge-${kind}`}>{kind.toUpperCase()}</span>;
}
