export interface StoredObject {
  url: string;
  key: string;
}

export interface StorageProvider {
  putObject(input: { key: string; body: ArrayBuffer; contentType: string }): Promise<StoredObject>;
}
