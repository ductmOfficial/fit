/** Hands the user a file to save. The name carries no personal data. */
export function downloadFile(fileName: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before freeing the blob.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/** Hands the user a JSON file to save. */
export function downloadJson(fileName: string, data: unknown): void {
  downloadFile(fileName, JSON.stringify(data, null, 2), "application/json");
}
