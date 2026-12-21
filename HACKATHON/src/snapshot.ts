
export async function getSnapshot(url: string, ts: string): Promise<string | null> {
    
  const link = `https://web.archive.org/web/${ts}id_/https://${url}`;

  try {
    const res = await fetch(link);
    if (!res.ok) {
      console.log("HTTP", res.status);
      return null;
    }
    return await res.text();
  } catch (err) {
    console.log("network error");
    return null;
  }
}