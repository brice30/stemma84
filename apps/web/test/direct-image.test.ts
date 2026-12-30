import { expect, it } from "vitest";
import { isDirectImage } from "../src/acts/directImage.ts";

it.each([
  ["https://archives.example.org/vues/0071.jpg", true],
  ["https://archives.example.org/acte.PDF?x=1", true],
  ["https://archives.example.org/iiif/abc/full/max/0/default.jpg", true],
  ["https://archives.example.org/series/1886?s=a_0001.jpg&img=a_0015.jpg", false],
  ["https://archives.example.org/ark:/123/abc", false],
  ["file:///c:/a.jpg", false],
  ["pas une adresse", false],
  [null, false],
])("%s : %s", (url, direct) => expect(isDirectImage(url)).toBe(direct));
