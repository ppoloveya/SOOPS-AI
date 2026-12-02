/**
 * 사진 일기. 사진은 이 기기의 IndexedDB에만 저장하고 서버로 보내지 않는다.
 * 저장할 때 캔버스에 다시 그려 JPEG로 만들기 때문에 원본의 위치·기기 정보(EXIF)가 남지 않는다.
 * 이 파일은 사진 저장만 한다. 사진 분석은 diagnosis.ts(/diagnosis)에서 한다.
 */
export const PHOTO_MAX_SIDE = 1024;
export const PHOTO_QUALITY = 0.85;
const DB_NAME = "soopsai-photos";
const STORE = "photos";
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export interface PhotoMeta {
  date: string;
  width: number;
  height: number;
  savedAt: string;
}

export interface PhotoRecord extends PhotoMeta {
  blob: Blob;
}

export function isPhotoDate(date: string): boolean {
  return ISO.test(date);
}

/** 긴 변이 max를 넘으면 비율을 유지한 채 줄인다. 이미 작으면 그대로 둔다. */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** 비교할 두 장: 가장 오래된 사진과 가장 최근 사진. 2장 미만이면 null. */
export function comparePair<T extends { date: string }>(photos: readonly T[]): { first: T; latest: T } | null {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.length >= 2 ? { first: sorted[0], latest: sorted[sorted.length - 1] } : null;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "date" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => db.close());
}

export async function listPhotos(): Promise<PhotoRecord[]> {
  const all = await tx<PhotoRecord[]>("readonly", s => s.getAll() as IDBRequest<PhotoRecord[]>);
  return all.sort((a, b) => a.date.localeCompare(b.date));
}

export async function deletePhoto(date: string): Promise<void> {
  await tx("readwrite", s => s.delete(date));
}

export async function clearPhotos(): Promise<void> {
  await tx("readwrite", s => s.clear());
}

/** 사진 파일을 줄여서 JPEG로 다시 만들어 그날의 사진으로 저장한다(같은 날짜는 덮어쓴다). */
export async function savePhoto(date: string, file: Blob): Promise<PhotoRecord> {
  if (!isPhotoDate(date)) throw new Error("invalid date");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", PHOTO_QUALITY));
  const record: PhotoRecord = { date, width, height, savedAt: new Date().toISOString(), blob };
  await tx("readwrite", s => s.put(record));
  return record;
}
