// The credit Unsplash asks for: the photographer's, and Unsplash's own.

import type { DailyPhoto } from "./photos";

/** Unsplash's home page, with the referral params its guidelines ask for. */
const UNSPLASH_URL =
  "https://unsplash.com/?utm_source=randombranch&utm_medium=referral";

const creditLink = "pointer-events-auto underline-offset-2 hover:underline";

/**
 * The credit Unsplash asks for: "Photo by <photographer> on Unsplash". "Photo"
 * links to the photo's own page, the name to the photographer's profile and
 * "Unsplash" to Unsplash (all with UTM params).
 */
export function PhotoCredit({
  photo,
  linkClassName = creditLink,
}: {
  photo: DailyPhoto;
  linkClassName?: string;
}) {
  return (
    <>
      <a
        href={photo.photoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClassName}
      >
        Photo
      </a>{" "}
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
