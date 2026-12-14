# Demo video

The hero video on the landing page, its poster and the GIF in the repository README are recorded by a script, so
they can be redone after any change of the interface.

1. Start the local site: `python3 serve.py 8765`.
2. Run `record.js` with Playwright (it is one function that takes `page`). It opens the studio at 1440×900 in the
   Lab, plays the scenario described at the top of the file and saves one JPEG per frame, 30 per second of video,
   into the folder named in `DIR`. The page clock is replaced, so the frame rate does not depend on how fast the
   frames are taken; the generation time shown on screen is still measured with the real clock.
3. Build the files: `POSTER_AT=11.5 sh scripts/demo-video/encode.sh <folder with frames>`. It needs `ffmpeg` and
   writes `web/media/demo.mp4`, `web/media/demo-poster.jpg` and `docs/demo.gif`.

## The video in the article

`record-article.js` records the clip under the first section of
[How a language model works](../../docsite/src/content/docs/docs/how-a-language-model-works.mdx): the Lily story at
step 22, head 4 of layer 3, the temperature slider and the replay. It expects the local site on port 8791
(`python3 serve.py 8791`) and the same Playwright setup. Build it with
`OUT=article-step POSTER_AT=6.5 sh scripts/demo-video/encode.sh <folder with frames>`, which writes
`web/media/article-step.mp4` and `web/media/article-step-poster.jpg`. If the clip changes length, update
`data-duration` on the `<video>` tag in both language versions of the article.
