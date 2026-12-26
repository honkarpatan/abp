import { FileSystemAdapter } from './index';
export interface AcodeFSDeps {
    acode?: any;
    fs?: any;
    toInternalUrl?: (uri: string) => Promise<string>;
}
export declare function createAcodeFS(deps?: AcodeFSDeps): FileSystemAdapter;
