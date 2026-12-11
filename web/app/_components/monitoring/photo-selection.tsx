'use client';

import { useEffect, useRef, useState } from 'react';

type Photo = { file: File; url: string };

export function usePhotoSelection() {
  const [photo, setPhoto] = useState<Photo>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo.url);
    };
  }, [photo]);

  function select(file: File) {
    setPhoto({ file, url: URL.createObjectURL(file) });
  }

  function clear() {
    setPhoto(undefined);
    if (inputRef.current) inputRef.current.value = '';
  }

  return { photo, inputRef, select, clear };
}

export function PhotoPreview({ photo, buttonClassName, onRemove }: { photo: Photo; buttonClassName: string; onRemove: () => void }) {
  return (
    <div className="mt-2 flex items-start gap-3">
      <img src={photo.url} alt="Vista previa de la foto" className="max-h-32 max-w-[60%] rounded-md object-contain" />
      <button type="button" className={buttonClassName} onClick={onRemove}>
        Quitar foto
      </button>
    </div>
  );
}
