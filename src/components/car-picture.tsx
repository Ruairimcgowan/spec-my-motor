import Image from "next/image";
import { pickStockPhoto, stockPhotoColour, type StockPhotoCar } from "@/lib/stock-photos";
import { CarSwatch } from "./car-swatch";

/**
 * A stand-in photo of the same model in a matching colour, clearly marked as an example, or the
 * paint-colour silhouette when we have no suitable photo. `className` sizes the frame.
 */
export function CarPicture({
  car,
  swatch,
  className = "",
  sizes,
  caption = false,
  preload = false,
}: {
  car: StockPhotoCar;
  swatch: string | null;
  className?: string;
  sizes: string;
  caption?: boolean;
  preload?: boolean;
}) {
  const photo = pickStockPhoto(car);
  if (!photo) return <CarSwatch hex={swatch} className={className} />;
  const what = `${photo.shows} ${stockPhotoColour(photo, car.paintName)}`;
  return (
    <figure className="shrink-0">
      <div
        className={`relative overflow-hidden bg-line ${className}`}
        title={caption ? undefined : `Example photo, not this car: ${what}. Photo: ${photo.author}`}
      >
        <Image
          src={photo.src}
          alt={`Example photo: ${what}`}
          fill
          sizes={sizes}
          preload={preload}
          className="object-cover"
        />
        <span className="absolute left-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          Example photo
        </span>
      </div>
      {caption && (
        <figcaption className="mt-1.5 text-xs text-muted">
          Not this car: {what}.{" "}
          <a href={photo.sourceUrl} className="underline" target="_blank" rel="noopener">
            Photo
          </a>{" "}
          by {photo.author},{" "}
          {photo.licenceUrl ? (
            <a href={photo.licenceUrl} className="underline" target="_blank" rel="noopener">
              {photo.licence}
            </a>
          ) : (
            photo.licence
          )}
          , via Wikimedia Commons.
        </figcaption>
      )}
    </figure>
  );
}
