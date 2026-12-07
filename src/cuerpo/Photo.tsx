import { useEffect, useState } from 'react';

/** Muestra un Blob guardado en el dispositivo; libera la URL al desmontar. */
export function Photo({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return <img className={className} src={url} alt={alt} />;
}
