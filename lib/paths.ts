export const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export function localPath(path: string) { return basePath + path; }
