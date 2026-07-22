// End-to-End Encryption Manager using Web Crypto API (AES-GCM 256-bit)

class CryptoManager {
  constructor() {
    this.key = null;
  }

  // Derive AES-GCM 256-bit key from room passcode or default room secret
  async initKey(roomSecret = 'codealpha_default_e2e_key_2026') {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(roomSecret.padEnd(32, '0').slice(0, 32));
    
    this.key = await window.crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  }

  // Encrypt string payload -> returns base64 ciphertext & IV
  async encrypt(text) {
    if (!this.key) await this.initKey();
    const encoder = new TextEncoder();
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    
    const encryptedContent = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      this.key,
      encoder.encode(text)
    );

    return {
      ciphertext: this.arrayBufferToBase64(encryptedContent),
      iv: this.arrayBufferToBase64(iv)
    };
  }

  // Decrypt base64 ciphertext & IV -> returns original text
  async decrypt(ciphertextB64, ivB64) {
    if (!this.key) await this.initKey();
    const decoder = new TextDecoder();
    const ciphertext = this.base64ToArrayBuffer(ciphertextB64);
    const iv = this.base64ToArrayBuffer(ivB64);

    try {
      const decryptedContent = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(iv) },
        this.key,
        ciphertext
      );
      return decoder.decode(decryptedContent);
    } catch (e) {
      console.error('Decryption failed:', e);
      return '[Encrypted message cannot be decrypted]';
    }
  }

  arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  base64ToArrayBuffer(base64) {
    const binaryString = window.atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }
}

const cryptoManager = new CryptoManager();
