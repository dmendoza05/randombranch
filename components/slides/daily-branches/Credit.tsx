// The credits Unsplash asks for: the photographer's, and Unsplash's own.

import { type DailyPhoto, UNSPLASH_URL } from "./photos";

export function UnsplashCredit() {
  return (
    <a
      href={UNSPLASH_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="pointer-events-auto shrink-0 font-mono text-white/70 underline-offset-2 hover:text-white hover:underline"
    >
      Photos from Unsplash
    </a>
  );
}

const creditLink = "pointer-events-auto underline-offset-2 hover:underline";

/**
 * The credit Unsplash asks for: "Photo by <photographer> on Unsplash", linking
 * the photographer's profile and Unsplash (both with UTM params). With
 * `linkPhoto`, "Photo" also links to the photo's own page.
 */
export function PhotoCredit({
  photo,
  linkPhoto = false,
  linkClassName = creditLink,
}: {
  photo: DailyPhoto;
  linkPhoto?: boolean;
  linkClassName?: string;
}) {
  return (
    <>
      {linkPhoto ? (
        <a
          href={photo.photoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClassName}
        >
          Photo
        </a>
      ) : (
        "Photo"
      )}{" "}
      by{" "}
      <a
        href={photo.authorUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`${linkClassName} font-medium`}
      >
        {photo.author}
      </a>{" "}
      on{" "}
      <a
        href={UNSPLASH_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClassName}
      >
        Unsplash
      </a>
    </>
  );
}
