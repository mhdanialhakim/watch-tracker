"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { prepareCoverFile } from "@/lib/covers/resize";
import { COVER_MAX_BYTES, isCoverType } from "@/lib/covers/shared";
import { ENTRY_LIMITS } from "@/lib/validation/entry";

import { CoverImage } from "./cover-image";

type CoverFieldProps = {
  /** The entry's current cover (edit mode) or the URL typed before a failed submit. */
  initialUrl?: string;
  fileErrors?: { message: string }[];
  urlErrors?: { message: string }[];
  /** Report "still resizing" so the form can disable submit meanwhile. */
  onBusyChange: (busy: boolean) => void;
};

export function CoverField({ initialUrl, fileErrors, urlErrors, onBusyChange }: CoverFieldProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null); // local blob: URL
  const [clientError, setClientError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false); // user clicked "Remove image"

  // Free the previous preview's memory when it changes or the component unmounts.
  useEffect(() => () => void (previewUrl && URL.revokeObjectURL(previewUrl)), [previewUrl]);

  function reset(error: string | null) {
    if (fileInput.current) fileInput.current.value = ""; // nothing will be uploaded
    setPreviewUrl(null);
    setNote(null);
    setClientError(error);
  }

  /**
   * Clear BOTH the chosen file and the URL field. The form then submits an empty
   * cover_image_url, which the server saves as "no cover"; on edit, the update action also
   * deletes the old file from Storage once the row no longer points at it.
   */
  function removeImage() {
    reset(null);
    if (urlInput.current) urlInput.current.value = "";
    setRemoved(true);
  }

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const original = event.target.files?.[0];
    if (!original) return reset(null);

    onBusyChange(true);
    try {
      // 1. Shrink big images in the browser (falls back to the original on any failure).
      const prepared = await prepareCoverFile(original);

      // 2. Client-side checks: quick feedback only. The server checks again, for real.
      if (!isCoverType(prepared.type)) return reset("Choose a JPEG, PNG or WebP image.");
      if (prepared.size > COVER_MAX_BYTES) return reset("This image is still over 2 MB.");

      // 3. Put the (possibly resized) file back into the input, so the form submits THAT file.
      if (prepared !== original && fileInput.current) {
        const transfer = new DataTransfer();
        transfer.items.add(prepared);
        fileInput.current.files = transfer.files;
      }

      setClientError(null);
      setRemoved(false);
      setNote(
        prepared !== original
          ? `Resized: ${formatSize(original.size)} → ${formatSize(prepared.size)}`
          : formatSize(prepared.size),
      );
      setPreviewUrl(URL.createObjectURL(prepared));
    } finally {
      onBusyChange(false);
    }
  }

  const shownUrl = previewUrl ?? (removed ? undefined : initialUrl);
  const fileError = clientError ? [{ message: clientError }] : fileErrors;

  return (
    <div className="flex flex-col gap-4 sm:col-span-2">
      <div className="flex items-start gap-4">
        {shownUrl ? (
          <div className="flex shrink-0 flex-col items-center gap-2">
            <CoverImage url={shownUrl} alt="Cover preview" width={72} height={108} />
            <Button type="button" variant="outline" size="sm" onClick={removeImage}>
              Remove image
            </Button>
          </div>
        ) : (
          <div className="flex h-[108px] w-[72px] shrink-0 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
            No cover
          </div>
        )}

        <Field data-invalid={Boolean(fileError)} className="flex-1">
          <FieldLabel htmlFor="cover_file">Upload cover</FieldLabel>
          <Input
            ref={fileInput}
            id="cover_file"
            name="cover_file"
            type="file"
            // image/* so phone photos (e.g. HEIC) can be picked and converted where possible.
            accept="image/*"
            onChange={handleChange}
            aria-invalid={Boolean(fileError)}
          />
          <FieldDescription>
            {note ?? "JPEG, PNG or WebP. Large images are resized automatically. Max 2 MB."}
          </FieldDescription>
          <FieldError errors={fileError} />
        </Field>
      </div>

      <Field data-invalid={Boolean(urlErrors)}>
        <FieldLabel htmlFor="cover_image_url">…or paste an image URL</FieldLabel>
        <Input
          ref={urlInput}
          id="cover_image_url"
          name="cover_image_url"
          type="url"
          maxLength={ENTRY_LIMITS.coverImageUrl}
          defaultValue={initialUrl}
          placeholder="https://…"
          aria-invalid={Boolean(urlErrors)}
        />
        <FieldDescription>An uploaded file replaces this URL.</FieldDescription>
        <FieldError errors={urlErrors} />
      </Field>
    </div>
  );
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.round(bytes / 1024)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
