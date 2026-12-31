import { Capacitor, registerPlugin } from '@capacitor/core';

/** 안드로이드의 「저장할 곳 고르기」 창 (android/…/SaveExportPlugin.java) */
interface SaveExportPlugin {
  save(options: { name: string; text: string }): Promise<{ saved: boolean }>;
}

const SaveExport = registerPlugin<SaveExportPlugin>('SaveExport');

/**
 * 글을 파일로 내보낸다. 저장했으면 true, 저장할 곳을 고르다 그만두었으면 false. 쓰지 못하면 예외를 던진다.
 * 앱의 WebView는 `<a download>`로 내려받지 못해(눌러도 아무 일이 없다) 안드로이드의 저장 창을 쓴다.
 */
export async function exportTextFile(name: string, text: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) return (await SaveExport.save({ name, text })).saved;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
