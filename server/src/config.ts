export interface ServerConfig {
  origin: string;
  certificateFile: string;
  privateKeyFile: string;
  stateDirectory: string;
  grantKeyFile: string;
  allowedExtensionIds: ReadonlySet<string>;
}
