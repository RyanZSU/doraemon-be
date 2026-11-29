/**
 * The server is deliberately zero-knowledge: it only ever stores opaque
 * AES-GCM blobs produced on the client. `iv` and `payload` are Base64 strings;
 * no plaintext diary content, tags or dates exist on the server.
 */
export interface EncryptedBlob {
  iv: string;
  payload: string;
}

export interface DiaryEntryView extends EncryptedBlob {
  clientId: string;
  updatedAt: string;
}

export interface DiaryOverviewView {
  /** Encrypts a fixed marker; lets a client verify an imported key. */
  keyCheck: EncryptedBlob | null;
  entries: DiaryEntryView[];
}

export const CLIENT_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;