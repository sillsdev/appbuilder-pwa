<!--
@component
The verse on image component.
-->
<script lang="ts">
    import { goto } from '$app/navigation';
    import { scriptureConfig } from '$assets/config';
    import FontList from '$lib/components/FontList.svelte';
    import { getAudioSourceInfo } from '$lib/data/audio';
    import { shareImage } from '$lib/data/share';
    import {
        currentFont,
        direction,
        fontChoices,
        monoIconColor,
        refs,
        s,
        selectedVerses,
        t,
        themeColors,
        voiCustomImage,
        windowSize
    } from '$lib/data/stores';
    import { ArrowDownIcon, ArrowUpIcon, TextAppearanceIcon } from '$lib/icons';
    import { ImageIcon } from '$lib/icons/image';
    import ImagesIcon from '$lib/icons/image/ImagesIcon.svelte';
    import { resolve } from '$lib/utils/paths';
    import { toPng } from 'html-to-image';
    import {
        AudioBufferSource,
        BufferTarget,
        canEncodeAudio,
        Mp4OutputFormat,
        Output,
        QUALITY_HIGH,
        VideoSample,
        VideoSampleSource,
        WebMOutputFormat
    } from 'mediabunny';
    import type { AudioEncodingConfig } from 'mediabunny';
    import { onDestroy, onMount } from 'svelte';
    import ColorPicker from 'svelte-awesome-color-picker';
    import Slider from './Slider.svelte';

    const backgroundURLs: Record<string, string> = import.meta.glob('./*', {
        eager: true,
        import: 'default',
        query: '?url',
        base: '/src/gen-assets/backgrounds'
    });
    const barColor = $derived($themeColors['SliderBarColor']);
    const progressColor = $derived($themeColors['SliderProgressColor']);
    const unselectedColor = $derived('grey');

    const viewportWidth_in_px = $derived(
        Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0)
    );
    const viewportHeight_in_px = $derived(
        Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0)
    );
    let downloadProgress = $state(0);
    const reference = $derived(selectedVerses.getCompositeReference());
    // The reference may contain right-to-left marks (RTL collections); keep them out of file names.
    const fileBaseName = $derived(reference.replace(/\u200F/g, ''));
    let verses: string = $state('');
    let imgSrc: string = $state('');
    let parentDiv: HTMLDivElement;
    const cnvFullScreen = $derived($windowSize.width < 450);
    const imageWidth = $derived(cnvFullScreen ? viewportWidth_in_px : viewportHeight_in_px / 2);
    const imageHeight = $derived(imageWidth);
    let cnv: HTMLCanvasElement;
    const collection = scriptureConfig?.bookCollections?.find((x) => x.id === $refs.collection);

    let cnv_background: HTMLImageElement | undefined = $state();
    let textbox: HTMLParagraphElement;
    let wordSelected: { word: string; color: string; uppercase: boolean } | undefined = $state();
    let words: { word: string; color: string; uppercase: boolean }[] = $state([]);
    let verseBold = $state($s?.['ui.text-on-image']['font-weight'] == 'bold');
    let verseItalic = $state($s?.['ui.text-on-image']['font-style'] == 'italic');
    let textFontSize = $state(13);
    let textFontSizeMin = $state(10);
    let textFontSizeMax = $state(60);
    let textFont = $state($currentFont);
    let refBold = $state(false);
    let refItalic = $state($s?.['ui.text-on-image']['font-style'] == 'italic');
    let refFontPercent = $state(80);
    let fontColor: string = $state(standardize_color(String($s?.['ui.text-on-image']['color'])));
    let wordColor: string = $state(standardize_color(String($s?.['ui.text-on-image']['color'])));
    let letterSpacing = $state(0);
    let lineHeightPercent = $state(0);
    const lineHeight = $derived(1 + lineHeightPercent / 100);
    let txtPadding = $state('0px');
    let txtVisibility = $state('');
    let textAlign = $state('center');
    let textboxWidthPercent = $state(84);
    let textboxWidth = $state(0);
    function updateTextboxWidth(percent: number) {
        // Keep the textbox centered on its current center while changing width,
        // shifting it only as needed to stay within the image.
        const parentRect = parentDiv.getBoundingClientRect();
        const center = textX + textboxWidth / 2;
        const newWidth = Math.min((imageWidth * percent) / 100, parentRect.width);
        textX = Math.min(
            Math.max(center - newWidth / 2, parentRect.left),
            parentRect.right - newWidth
        );
        textboxWidth = newWidth;
    }
    let textShadowMode = $state('glow');
    let textShadowValue = $state(15);
    const textShadow = $derived(
        textShadowMode == 'none'
            ? ''
            : (textShadowMode == 'shadow-sm'
                  ? (textFontSize * textShadowValue) / 100 +
                    'px ' +
                    (textFontSize * textShadowValue) / 100 +
                    'px ' +
                    (textFontSize * textShadowValue) / 100
                  : '0 0 ' + ((textFontSize * textShadowValue) / 100) * 2) + 'px black'
    );
    let imageBrightness = $state(100);
    let imageContrast = $state(100);
    let imageSaturation = $state(100);
    let imageBlur = $state(0);

    const optionIcons = [
        ImageIcon.Image,
        ...($fontChoices.length > 1 ? [ImageIcon.FontChoice] : []),
        TextAppearanceIcon,
        ImageIcon.FormatAlignCenter,
        ImageIcon.FormatColorFill,
        ImageIcon.WordSelect,
        ImageIcon.TextShadow,
        ImageIcon.Brightness,
        ImageIcon.Blur,
        ImageIcon.Reference
    ];
    const wordEditorIndex = optionIcons.indexOf(ImageIcon.WordSelect);

    function standardize_color(str: string) {
        var ctx = document.createElement('canvas').getContext('2d');
        if (!ctx) {
            return str;
        }
        ctx.fillStyle = str;
        return ctx.fillStyle;
    }

    $effect(() => {
        render(cnv_background, imageBrightness, imageContrast, imageSaturation, imageBlur);
    });

    function render(
        background: HTMLImageElement | undefined,
        imgBrightness: number,
        imgContrast: number,
        imgSaturation: number,
        imgBlur: number
    ) {
        if (!cnv) {
            return;
        }
        if (!background) {
            return;
        }
        const context = cnv.getContext('2d');
        if (context) {
            context.filter = `brightness(${imgBrightness}%) contrast(${imgContrast}%) saturate(${imgSaturation}%) blur(${imgBlur}px)`;
            context.drawImage(background, 0, 0, cnv.width, cnv.height);
        }
    }

    $effect(() => {
        updateImgSrc(imgSrc);
    });

    function updateImgSrc(imgSrc: string) {
        const img = new Image();
        img.src = imgSrc;
        // Make sure the image is loaded first otherwise nothing will draw.
        img.onload = function () {
            cnv_background = img;
        };
    }

    let resizeStartSize = 0;
    let resizeStartDistance = 0; //These are variables for the 2-finger resize

    function getDistance(t1: Touch, t2: Touch) {
        const dx = t2.clientX - t1.clientX;
        const dy = t2.clientY - t1.clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }
    function onTouchStart(e: TouchEvent) {
        if (e.touches.length === 2) {
            const [t1, t2] = e.touches;
            resizeStartDistance = getDistance(t1, t2);
            resizeStartSize = textboxWidth;
        }
    } //2-finger resize

    function onTouchMove(e: TouchEvent) {
        if (e.touches.length === 2) {
            e.preventDefault();
            if (dragging) {
                stopDrag();
            }
            const [t1, t2] = e.touches;
            const currentDistance = getDistance(t1, t2);
            const rect = parentDiv.getBoundingClientRect();

            if (resizeStartDistance <= 0) {
                return;
            }
            const scale = currentDistance / resizeStartDistance;
            let newWidth = resizeStartSize * scale;
            const maxSizeX = rect.right - textX;
            if (newWidth > maxSizeX) {
                textX = Math.max(rect.right - newWidth, rect.left);
                textboxWidth = Math.min(newWidth, rect.right - textX);
            } else {
                newWidth = Math.min(Math.max(50, newWidth), maxSizeX);

                const sizeDifference = textboxWidth - newWidth;
                textX = Math.max(textX + sizeDifference / 2, rect.left);
                textboxWidth = newWidth;
            }
            textboxWidthPercent = (textboxWidth * 100) / imageWidth;

            const childRect = textbox.getBoundingClientRect();
            textY = Math.min(textY, Math.max(rect.height - childRect.height, rect.top));
        }
    } //2-finger resize

    let resizing = false;
    let resizeStartX: number, resizeStartWidth: number;
    function startResize(e: PointerEvent) {
        e.stopPropagation();
        e.preventDefault();
        resizing = true;
        resizeStartX = e.clientX;
        resizeStartWidth = textboxWidth;

        window.addEventListener('pointermove', resize);
        window.addEventListener('pointerup', stopResize);
    } //This is for resizing the textbox
    function resize(e: PointerEvent) {
        if (!resizing) {
            return;
        }
        const newWidth = resizeStartWidth + e.clientX - resizeStartX;
        const rect = parentDiv.getBoundingClientRect();
        const maxSizeX = rect.right - textX;
        textboxWidth = Math.min(Math.max(50, newWidth), maxSizeX);
        textboxWidthPercent = (textboxWidth * 100) / imageWidth;
    }
    function stopResize() {
        resizing = false;
        window.removeEventListener('pointermove', resize);
        window.removeEventListener('pointerup', stopResize);
    }

    /**
     * 1. Start with the inital size of the text being 7% of the height of the image.
     * 2. For larger passages of text, change the initial size until the height of the
     * text is < 80% of the height.
     * 3. Change the size until you get to 90% of the height and use that as the max size.
     *
     * This is an approximation and it is possible for the text to grow larger than the image
     * due to different text properties.  It is okay.
     *
     * The text has to re-render in order to get the text height at the different sizes so we
     * need to use the `ResizeObserver` and there are three passes through the `ResizeObserver`.
     * 1. decrease the percentage by 1/2% until we get to 80%. We will already be there with shorter text. (fontSize = undefined)
     * 2. increase the percentage by 2% until we get to 90%. (fontSize defined, fontSizeMax = undefined)
     * 3. reset back to the initial text size we figured out in #1 so that we can center the text. (fontsize and fontSizeMax define)
     */
    function initFontSizesAndCenterText(textArea?: {
        left: number;
        top: number;
        width: number;
        height: number;
    }) {
        const textOverlay = document.getElementById('verseOnImageTextDiv');
        if (!textOverlay) {
            return;
        }
        let fontSize: number;
        let fontSizeMax: number;
        txtVisibility = 'hidden'; // hide until done calculating sizes

        const getFontSize = (percent: number, height: number) => {
            const px2pt = (px: number) => (px * 72) / 96;
            return px2pt((percent * height) / 100);
        };
        let fontSizePercent = 7;
        textFontSize = getFontSize(fontSizePercent, imageHeight);
        const parentRect = parentDiv.getBoundingClientRect();
        if (textArea) {
            textX = parentRect.left + parentRect.width * textArea.left;
            textY = 16 + parentRect.top + parentRect.height * textArea.top;
            textboxWidth = parentRect.width * textArea.width;
        }

        const adjustFontSize = () => {
            const maxHeight = textArea?.height || 0.8;
            if (!fontSize) {
                if (textOverlay.offsetHeight > maxHeight * imageHeight && fontSizePercent > 0.5) {
                    fontSizePercent -= 0.5;
                    textFontSize = getFontSize(fontSizePercent, imageHeight);
                } else {
                    fontSize = textFontSize;
                    fontSizePercent += 2.0;
                    textFontSize = getFontSize(fontSizePercent, imageHeight);
                }
            } else if (!fontSizeMax) {
                if (textOverlay.offsetHeight < 0.9 * imageHeight) {
                    fontSizePercent += 2.0;
                    textFontSize = getFontSize(fontSizePercent, imageHeight);
                } else {
                    fontSizeMax = textFontSize;
                    textFontSizeMax = fontSizeMax;
                    textFontSize = fontSize;
                }
            } else {
                const parentRect = parentDiv.getBoundingClientRect();
                const childRect = textbox.getBoundingClientRect();
                if (textArea) {
                    textX = parentRect.left + parentRect.width * textArea.left;
                    textY =
                        16 +
                        parentRect.top +
                        parentRect.height * textArea.top +
                        (parentRect.height * textArea.height - childRect.height) / 2;
                    textboxWidth = parentRect.width * textArea.width;
                } else {
                    textX = parentRect.left + (parentRect.width - textboxWidth) / 2;
                    textY = parentRect.top + (parentRect.height - childRect.height) / 2;
                }

                resizeObserver.unobserve(textOverlay);
                txtVisibility = '';
            }
        };
        const resizeObserver = new ResizeObserver(adjustFontSize);
        resizeObserver.observe(textOverlay);
    }
    function setImageBackground(
        backgroundImage:
            | {
                  width: string;
                  height: string;
                  filename: string;
                  textArea?: { left: number; top: number; width: number; height: number };
              }
            | undefined
    ) {
        if (backgroundImage) {
            imgSrc = backgroundURLs[`./${backgroundImage.filename}`];
            initFontSizesAndCenterText(backgroundImage.textArea);
        }
    }

    onMount(async () => {
        updateTextboxWidth(textboxWidthPercent);
        verses = await selectedVerses.getCompositeText();
        if ($voiCustomImage.cropped) {
            imgSrc = $voiCustomImage.cropped;
            initFontSizesAndCenterText();
        } else {
            setImageBackground(scriptureConfig.backgroundImages?.[0]);
        }

        centerButton(0);
        const parentRect = parentDiv.getBoundingClientRect();
        const childRect = textbox.getBoundingClientRect();
        textX = parentRect.left + (parentRect.width - childRect.width) / 2;
        textY = parentRect.top + (parentRect.height - childRect.height) / 2;

        words = verses.split(' ').map((word) => ({
            word: word,
            color: '',
            uppercase: false
        }));
    });

    // Share button feature:
    export function shareCanvas() {
        const original = document.getElementById('verseOnImgPreview');
        if (!original) {
            console.error('Error getting preview to export');
            return;
        }

        const clone = original.cloneNode(true) as HTMLElement; //Clone the verse on image so we can make adjustments to it for the export without affecting the preview.

        const origCanvas = original.querySelector('canvas');
        const cloneCanvas = clone.querySelector('canvas');
        if (!cloneCanvas || !origCanvas) {
            console.error('Error getting canvas to export');
            return;
        }
        cloneCanvas.width = origCanvas.width;
        cloneCanvas.height = origCanvas.height;
        const ctx = cloneCanvas.getContext('2d');
        if (ctx) {
            ctx.drawImage(origCanvas, 0, 0); //Copy the canvas bitmap.
        }

        clone.style.position = 'absolute';
        clone.style.left = '0px';
        clone.style.top = '0px';
        clone.style.zIndex = '-9999'; //Make sure the clone isn't visible

        var cloneParagraph = clone.querySelector('p');
        const parentRect = parentDiv.getBoundingClientRect();
        if (cloneParagraph) {
            cloneParagraph.style.left = textX - parentRect.left + 'px';
            cloneParagraph.style.top = textY - parentRect.top + 'px'; //Adjust the textbox so it shows up in the correct place
        }

        document.body.appendChild(clone);
        toPng(clone)
            .then(function (dataUrl) {
                document.body.removeChild(clone); //Get rid of the clone once we're done
                fetch(dataUrl)
                    .then((response) => response.blob())
                    .then((blob) => {
                        shareImage(reference, verses, fileBaseName + '.png', blob);
                    })
                    .catch((error) => {
                        console.error('Error fetching data:', error);
                    });
            })
            .catch(function (error) {
                console.error('oops, something went wrong!', error);
            })
            .finally(() => {
                if (clone.isConnected) {
                    document.body.removeChild(clone);
                }
            });
    }
    export function downloadCanvas() {
        const original = document.getElementById('verseOnImgPreview');
        if (!original) {
            console.error('Error getting preview to export');
            return;
        }

        const clone = original.cloneNode(true) as HTMLElement; //Clone the verse on image so we can make adjustments to it for the export without affecting the preview.

        const origCanvas = original.querySelector('canvas');
        const cloneCanvas = clone.querySelector('canvas');
        if (!cloneCanvas || !origCanvas) {
            console.error('Error getting canvas to export');
            return;
        }
        cloneCanvas.width = origCanvas.width;
        cloneCanvas.height = origCanvas.height;
        const ctx = cloneCanvas.getContext('2d');
        if (ctx) {
            ctx.drawImage(origCanvas, 0, 0); //Copy the canvas bitmap.
        }

        clone.style.position = 'absolute';
        clone.style.left = '0px';
        clone.style.top = '0px';
        clone.style.zIndex = '-9999'; //Make sure the clone isn't visible

        var cloneParagraph = clone.querySelector('p');
        const parentRect = parentDiv.getBoundingClientRect();
        if (cloneParagraph) {
            cloneParagraph.style.left = textX - parentRect.left + 'px';
            cloneParagraph.style.top = textY - parentRect.top + 'px'; //Adjust the textbox so it shows up in the correct place
        }

        document.body.appendChild(clone);
        toPng(clone)
            .then(function (dataUrl) {
                document.body.removeChild(clone); //Get rid of the clone once we're done
                fetch(dataUrl)
                    .then((response) => response.blob())
                    .then((blob) => {
                        const filename = fileBaseName + '.png';
                        const file = new File([blob], filename, { type: 'image/png' });
                        const url = URL.createObjectURL(file);

                        const anchor = document.createElement('a');
                        anchor.href = url;
                        anchor.download = filename;
                        anchor.click();

                        URL.revokeObjectURL(url);
                    })
                    .catch((error) => {
                        console.error('Error fetching data:', error);
                    });
            })
            .catch(function (error) {
                console.error('oops, something went wrong!', error);
            })
            .finally(() => {
                if (clone.isConnected) {
                    document.body.removeChild(clone);
                }
            });
    }
    async function pickSupportedAudioConfig() {
        const candidates: AudioEncodingConfig[] = [
            { codec: 'aac', bitrate: 128000 },
            { codec: 'aac', bitrate: 96000 },
            { codec: 'aac', bitrate: 64000 },
            {
                codec: 'opus',
                bitrate: 96000
            }
        ];

        for (const cfg of candidates) {
            if (await canEncodeAudio(cfg.codec, cfg)) {
                return cfg;
            }
        }

        throw new Error('No supported AAC configuration found.');
    } //This is used to determine a supported audio configuration. It first tries AAC (Which can be used for mp4 files), but then falls back to opus (And thus a webm file) if AAC isn't supported
    let cancelDownload = false;
    export async function downloadVideo() {
        cancelDownload = false;
        let clone: HTMLElement | undefined;
        let sample: VideoSample | undefined;
        const audioCtx = new AudioContext();
        downloadProgress = 1;
        try {
            const original = document.getElementById('verseOnImgPreview');
            if (!original) {
                console.error('Error getting preview to export');
                return;
            }

            clone = original.cloneNode(true) as HTMLElement; //Clone the verse on image so we can make adjustments to it for the export without affecting the preview.

            const origCanvas = original.querySelector('canvas');
            const cloneCanvas = clone.querySelector('canvas');
            if (!cloneCanvas || !origCanvas) {
                console.error('Error getting canvas to export');
                return;
            }
            cloneCanvas.width = origCanvas.width & ~1;
            cloneCanvas.height = origCanvas.height & ~1;
            const ctx = cloneCanvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(origCanvas, 0, 0); //Copy the canvas bitmap.
            }

            clone.style.position = 'absolute';
            clone.style.left = '0px';
            clone.style.top = '0px';
            clone.style.zIndex = '-9999'; //Make sure the clone isn't visible

            var cloneParagraph = clone.querySelector('p');
            const parentRect = parentDiv.getBoundingClientRect();
            if (cloneParagraph) {
                cloneParagraph.style.left = textX - parentRect.left + 'px';
                cloneParagraph.style.top = textY - parentRect.top + 'px'; //Adjust the textbox so it shows up in the correct place
            }

            document.body.appendChild(clone);
            const pngUrl = await toPng(clone);
            const img = new Image();
            img.src = pngUrl;
            await img.decode();
            const bitmap = await createImageBitmap(img, {
                resizeWidth: img.width & ~1, // force even
                resizeHeight: img.height & ~1, // force even
                resizeQuality: 'high'
            });
            downloadProgress = 10;
            if (cancelDownload) {
                return;
            }

            const frame = new VideoFrame(bitmap, {
                timestamp: 0,
                duration: 1_000_000
            });
            sample = new VideoSample(frame);

            const audioConfig: AudioEncodingConfig = await pickSupportedAudioConfig();
            const useWebm = audioConfig.codec === 'opus';

            const output = new Output({
                format: useWebm ? new WebMOutputFormat() : new Mp4OutputFormat(),
                target: new BufferTarget()
            });
            const videoSource = new VideoSampleSource({
                codec: useWebm ? 'vp9' : 'avc',
                bitrate: QUALITY_HIGH
            });

            output.addVideoTrack(videoSource);
            downloadProgress = 20;
            if (cancelDownload) {
                return;
            }

            const audioSourceInfo = await getAudioSourceInfo({
                collection: $refs.collection,
                book: $refs.book,
                chapter: $refs.chapter
            });
            if (!audioSourceInfo?.source) {
                throw new Error('No audio source available for this chapter');
            }
            downloadProgress = 30;
            if (cancelDownload) {
                return;
            }

            const audioSource = new AudioBufferSource(audioConfig);
            output.addAudioTrack(audioSource);
            await output.start();
            downloadProgress = 40;
            if (cancelDownload) {
                return;
            }
            await videoSource.add(sample);
            downloadProgress = 50;
            if (cancelDownload) {
                return;
            }

            const audioBlob = await fetch(audioSourceInfo?.source).then((r) => r.blob());
            downloadProgress = 60;
            if (cancelDownload) {
                return;
            }
            const audioBuffer = await audioCtx.decodeAudioData(await audioBlob.arrayBuffer());
            downloadProgress = 70;
            if (cancelDownload) {
                return;
            }

            const sampleRate = audioBuffer.sampleRate;

            for (let i = 0; i < $selectedVerses.length; i++) {
                let startFrame = 0;
                let endFrame = 0;
                for (var j = 0; j < (audioSourceInfo?.timing?.length || 0); j++) {
                    const timing = audioSourceInfo?.timing?.[j];
                    const verse = timing?.tag?.replace(/\D/g, '');
                    if (verse === $selectedVerses[i].verse) {
                        if (!startFrame) {
                            startFrame = Math.floor((timing?.starttime || 0) * sampleRate);
                            endFrame = Math.floor((timing?.endtime || 0) * sampleRate);
                        } else {
                            endFrame = Math.floor((timing?.endtime || 0) * sampleRate);
                        }
                    }
                }
                if (endFrame <= startFrame) {
                    console.warn(`No timing found for verse ${$selectedVerses[i].verse}, skipping`);
                    continue;
                }
                const trimmedBuffer = audioCtx.createBuffer(
                    audioBuffer.numberOfChannels,
                    endFrame - startFrame,
                    sampleRate
                );

                for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
                    const src = audioBuffer.getChannelData(ch);
                    const dst = trimmedBuffer.getChannelData(ch);
                    dst.set(src.slice(startFrame, endFrame));
                }

                await audioSource.add(trimmedBuffer);
            }
            await output.finalize();
            downloadProgress = 80;
            if (cancelDownload) {
                return;
            }

            const buffer = output.target.buffer as BlobPart;
            const blob = new Blob([buffer], {
                type: useWebm ? 'video/webm' : 'video/mp4'
            });
            const filename = fileBaseName + (useWebm ? '.webm' : '.mp4');
            const file = new File([blob], filename, {
                type: useWebm ? 'video/webm' : 'video/mp4'
            });
            downloadProgress = 90;
            const url = URL.createObjectURL(file);

            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = filename;
            anchor.click();

            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Error generating video export:', error);
        } finally {
            if (clone?.isConnected) {
                document.body.removeChild(clone);
            }
            sample?.close();
            cancelDownload = false;
            downloadProgress = 0;
            await audioCtx?.close();
        }
    }

    // EditorTabs centering feature:

    let active_editor_index = $state(-1);

    function adjustCarousel(n: number) {
        const container = document.getElementById('editorTabs');
        if (!container) {
            return;
        }
        const containerRect = container.getBoundingClientRect();
        const buttons = document.querySelectorAll('#editorTabs button');
        const button = n >= 0 && n < buttons.length ? buttons[n] : null;
        if (button) {
            const buttonRect = button.getBoundingClientRect();

            const scrollOffset =
                buttonRect.left -
                containerRect.left -
                containerRect.width / 2 +
                buttonRect.width / 2;

            container.scrollBy({ left: scrollOffset, behavior: 'smooth' });
        }

        // Remove the activeButton class from all buttons
        buttons.forEach((btn) => {
            btn.classList.remove('activeButton');
        });

        // Set the clicked button as the activeButton
        active_editor_index = n;
        if (button) {
            button.classList.add('activeButton');
        }
    }

    function centerButton(n: number) {
        adjustCarousel(n);

        let carousel = document.getElementById('editorsPane') as HTMLDivElement;
        const editors = carousel.children as HTMLCollectionOf<HTMLElement>; // document.querySelectorAll('#editorsPane div');// Get the carousel's children.
        if (n < editors.length) {
            const itemWidth = editors[0].offsetWidth; // Calculate the width of each carousel item

            // In RTL, scrollLeft is 0 at the start and negative toward the end,
            // so a positive value would be clamped to 0 (always the first pane).
            const sign = getComputedStyle(carousel).direction === 'rtl' ? -1 : 1;
            const scrollDistance = sign * n * itemWidth; // Calculate the total scroll distance to reach the nth child

            carousel.scrollTo({ left: scrollDistance, behavior: 'auto' }); // Scroll the carousel to the desired position
        } else {
            console.error('Invalid child index');
        }
    }

    // textbox Draggability:

    let textX = $state(0);
    let textY = $state(0);
    let dragging = false;
    let offsetX: number, offsetY: number;
    let previousParentLeft = 0;
    onMount(() => {
        previousParentLeft = parentDiv.getBoundingClientRect().left;
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    });
    function onResize() {
        textX = parentDiv.getBoundingClientRect().left - previousParentLeft + textX; //It looks like this doesn't need to be done with y because the canvas doesn't move when the window height is changed.
        previousParentLeft = parentDiv.getBoundingClientRect().left;
    }

    function drag(event: PointerEvent) {
        if (dragging) {
            // Prevent child div from going outside the parent borders
            const parentRect = parentDiv.getBoundingClientRect();
            const childRect = textbox.getBoundingClientRect();
            textX = event.clientX - offsetX;
            textY = event.clientY - offsetY;
            const newX = event.clientX - offsetX - parentRect.left;
            const newY = event.clientY - offsetY - parentRect.top;

            textX = Math.max(
                0 + parentRect.left,
                Math.min(newX, parentRect.width - childRect.width) + parentRect.left
            );
            textY = Math.max(
                16 + parentRect.top,
                Math.min(newY, parentRect.height - childRect.height) + parentRect.top
            );
        }
    }

    function stopDrag() {
        dragging = false;
        window.removeEventListener('pointermove', drag);
        window.removeEventListener('pointerup', stopDrag);
    }
    function startDrag(event: PointerEvent) {
        dragging = true;
        offsetX = event.clientX - textX;
        offsetY = event.clientY - textY;

        window.addEventListener('pointermove', drag);
        window.addEventListener('pointerup', stopDrag);
    }
    onDestroy(() => {
        window.removeEventListener('pointermove', resize);
        window.removeEventListener('pointerup', stopResize);
        window.removeEventListener('pointermove', drag);
        window.removeEventListener('pointerup', stopDrag);
    });
    $effect(() => {
        if (wordSelected) {
            wordSelected.color = `color:${wordColor};`;
        }
    });
    let scrollTimeout: NodeJS.Timeout | undefined;
</script>

<div
    id="verseOnImageContainer"
    class="flex flex-col flex-nowrap max-w-breakpoint-sm mx-auto"
    style="height: 100%; max-width: {imageWidth}px;"
    style:direction={$direction}
>
    <!-- verseOnImgPreview -->
    <div id="verseOnImgPreviewContainer" class="flex flex-col items-center">
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
            id="verseOnImgPreview"
            bind:this={parentDiv}
            class="flex flex-col touch-none pt-4"
            style="width:{imageWidth}px; height:{imageHeight}px;"
            ontouchstart={onTouchStart}
            ontouchmove={onTouchMove}
        >
            <!-- Preview display of the image and text -->

            <canvas
                bind:this={cnv}
                width={cnvFullScreen ? viewportWidth_in_px + 'px' : viewportHeight_in_px / 2 + 'px'}
                height={cnvFullScreen
                    ? viewportWidth_in_px + 'px'
                    : viewportHeight_in_px / 2 + 'px'}
                style="position: relative; z-index: 1;"
            ></canvas>

            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <p
                id="verseOnImageTextDiv"
                style="
                    position: absolute;
                    z-index: 2;
                    width: {textboxWidth}px;
                    height: auto;
                    max-width: {imageWidth}px;
                    color: {fontColor};
                    font-family: {textFont};
                    font-size: {textFontSize}pt;
                    {verseBold ? 'font-weight: bold;' : ''}
                    {verseItalic ? 'font-style: italic;' : ''}
                    letter-spacing: {letterSpacing / 100}em;
                    line-height: {lineHeight};
                    padding: {txtPadding};
                    text-align: {textAlign};
                    text-shadow: {textShadow};
                    user-drag: none;
                    border: none;
                    left: {textX}px;
                    top: {textY}px;
                    visibility: {txtVisibility};
                "
                class="select-none"
                bind:this={textbox}
                onpointerdown={startDrag}
            >
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <span
                    class="absolute top-0 right-0 w-3 h-full bg-transparent cursor-e-resize z-50 pointer-events-auto"
                    onpointerdown={startResize}
                ></span>
                {#each words as word, i}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <span
                        onclick={() => {
                            if (active_editor_index === wordEditorIndex) {
                                word.color = `color:${wordColor};`;
                                wordSelected = word;
                            }
                        }}
                        style={word.color}
                        >{word.uppercase
                            ? word.word.toLocaleUpperCase(collection?.languageCode)
                            : word.word} &#8203;</span
                    >
                {/each}
                <span
                    id="verseOnImageRefDiv"
                    class="flex flex-col justify-center items-center"
                    style="height: {textFontSize * 1.5}pt;"
                >
                    <span
                        class="flex flex-col justify-center items-center"
                        style="
                            font-size: {(textFontSize * refFontPercent) / 100}pt;
                            {refBold ? 'font-weight: bold;' : 'font-weight: normal;'}
                            {refItalic ? 'font-style: italic;' : 'font-style: normal;'}
                            height: {textFontSize}pt;
                            width: {textboxWidth}px;
                            position: absolute;
                            bottom: 0;
                        "
                    >
                        {reference}
                    </span>
                </span>
            </p>
        </div>
    </div>

    <!-- Editor Tabs -->
    <div
        id="editorTabs"
        class="flex flex-row flex-nowrap"
        style="
            overflow-x: scroll;
            overflow-y: visible;
            min-height: 2.7rem;
            z-index: 3;
            --tabWidth: {imageWidth / 5}px;
            background-color: {$themeColors['ImageTabsBackgroundColor']};
        "
    >
        <!-- NavBar of tab buttons to bring up the different editor panes -->
        {#each optionIcons as icon, i}
            {@const Icon = icon}
            <button
                class="dy-btn-sm dy-btn-ghost"
                onclick={() => centerButton(i)}
                class:activeButton={active_editor_index == i}
            >
                <Icon color={active_editor_index == i ? progressColor : unselectedColor}></Icon>
            </button>
        {/each}
    </div>

    <!-- Pane for the current editor -->
    <div
        id="editorsPane"
        class="dy-w-64 dy-carousel dy-rounded-box"
        style="
            background-color: {$themeColors['DialogBackgroundColor']};
            z-index: 3;
            overflow-x: hidden;
            overflow-y: hidden;
            touch-action: none;
        "
        onscroll={(e) => {
            const el: HTMLDivElement = e.currentTarget;
            clearTimeout(scrollTimeout);
            scrollTimeout = setTimeout(() => {
                // scrollLeft is negative in RTL layouts
                const index = Math.round(Math.abs(el?.scrollLeft) / el?.clientWidth);
                adjustCarousel(index);
            }, 25);
        }}
    >
        <!-- Image Selector -->
        <div
            id="image_selector_pane"
            class="dy-carousel-item editor_pane overflow-y-auto"
            style="
                width:100%;
                height: auto;
                --imgWidth: {imageWidth / 4}px;
            "
        >
            <div id="image_selector_grid" class="grid grid-cols-4" style="height: fit-content;">
                <!-- Camera roll button -->
                <div class="flex items-center justify-center image_selector_pane_box">
                    <button
                        class="dy-btn-sm dy-btn-ghost"
                        style="cursor: pointer;"
                        onclick={() => {
                            document.getElementById('fileInput')?.click();
                        }}
                    >
                        <ImagesIcon color={$monoIconColor} />
                    </button>
                    <input
                        type="file"
                        accept="image/*"
                        id="fileInput"
                        style="display: none; visibility: none;"
                        onchange={(event) => {
                            const input = event.target as HTMLInputElement;
                            const selectedFile = input.files ? input.files[0] : null;
                            if (selectedFile) {
                                let selectedSrc = URL.createObjectURL(selectedFile);
                                voiCustomImage.update((v) => ({
                                    ...v,
                                    original: selectedSrc
                                }));
                                goto(resolve('/image/upload'));
                            }
                        }}
                    />
                </div>
                {#each scriptureConfig.backgroundImages as imgObj}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                    <!-- svelte-ignore a11y_missing_attribute -->
                    <img
                        src={backgroundURLs[`./${imgObj.filename}`]}
                        class="image_selector_pane_box"
                        onclick={() => {
                            setImageBackground(imgObj);
                        }}
                    />
                {/each}
            </div>
        </div>

        <!-- Font Selector Pane -->
        {#if $fontChoices.length > 1}
            <div class="dy-carousel-item items-center editorPane">
                <FontList bind:selectedFont={textFont} />
            </div>
        {/if}

        <!-- Font Editor Pane -->
        <div class="dy-carousel-item editorPane items-center">
            <div class="flex flex-row items-center">
                <!-- Bold button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        verseBold = !verseBold;
                    }}
                >
                    <ImageIcon.FormatBold color={verseBold ? progressColor : unselectedColor} />
                </button>

                <!-- Italic button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        verseItalic = !verseItalic;
                    }}
                >
                    <ImageIcon.FormatItalic color={verseItalic ? progressColor : unselectedColor} />
                </button>
            </div>

            <!-- Font size slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <TextAppearanceIcon color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={textFontSize}
                        {barColor}
                        {progressColor}
                        min={textFontSizeMin}
                        max={textFontSizeMax}
                    />
                </div>
            </div>

            <!-- Letter spacing? slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.LetterSpacing color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={letterSpacing}
                        {barColor}
                        {progressColor}
                        min={0}
                        max={20}
                    />
                </div>
            </div>
        </div>

        <!-- Text Alignment and Width and Line Height Pane -->
        <div class="dy-carousel-item items-center editorPane">
            <div class="flex flex-row items-center">
                <!-- Left align button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        textAlign = 'left';
                    }}
                >
                    <ImageIcon.FormatAlignLeft
                        color={textAlign == 'left' ? progressColor : unselectedColor}
                    />
                </button>

                <!-- Center align button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        textAlign = 'center';
                    }}
                >
                    <ImageIcon.FormatAlignCenter
                        color={textAlign == 'center' ? progressColor : unselectedColor}
                    />
                </button>

                <!-- Right align button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        textAlign = 'right';
                    }}
                >
                    <ImageIcon.FormatAlignRight
                        color={textAlign == 'right' ? progressColor : unselectedColor}
                    />
                </button>
            </div>

            <!-- Line height slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.FormatLineSpacing color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={lineHeightPercent}
                        {barColor}
                        {progressColor}
                        min={-20}
                        max={100}
                    />
                </div>
            </div>

            <!-- Width slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.TextWidth color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={
                            () => textboxWidthPercent,
                            (t) => {
                                textboxWidthPercent = t;
                                updateTextboxWidth(t);
                            }
                        }
                        {barColor}
                        {progressColor}
                        min={20}
                        max={100}
                    />
                </div>
            </div>
        </div>

        <!-- Font Color Pane -->
        <div class="dy-carousel-item editorPane" style="padding-top: 1rem;">
            <!-- Color Picker -->
            <!-- Color picker contents are always LTR (hex codes, hue/saturation layout),
                 but its placement follows the interface direction (flex-start). -->
            <div dir="ltr" style="align-self: flex-start;">
                <ColorPicker isDialog={false} bind:hex={fontColor} />
            </div>
        </div>

        <!-- Word Editor Pane -->
        <div class="dy-carousel-item editorPane" style="padding-top: 1rem;">
            <div class="text-sm text-center" style="color: var(--TextColor);">
                {$t['Text_On_Image_Highlight_Words']}
            </div>
            <div class="flex flex-row flex-wrap flex-wrap-reverse gap-5">
                <div dir="ltr" style="display: contents;">
                    <ColorPicker bind:hex={wordColor} isDialog={false} />
                </div>
                <div class="flex flex-row gap-2 justify-center grow">
                    <div class="flex items-center">
                        <button
                            class="flex items-center text-base bg-gray-300 p-2 text-gray-500"
                            style="{wordSelected?.uppercase
                                ? 'color:var(--SliderProgressColor);'
                                : ''} font-family: 'system-ui';"
                            onclick={() => {
                                if (wordSelected) {
                                    wordSelected.uppercase = true;
                                }
                            }}
                            >A<ArrowUpIcon
                                width="12px"
                                height="12px"
                                color={wordSelected?.uppercase
                                    ? 'var(--SliderProgressColor)'
                                    : '#6B7280'}
                            ></ArrowUpIcon></button
                        >
                    </div>
                    <div class="flex items-center">
                        <button
                            class="flex items-center text-base bg-gray-300 p-2 text-gray-500"
                            style="{wordSelected?.uppercase === false
                                ? 'color:var(--SliderProgressColor);'
                                : ''} font-family: 'system-ui';"
                            onclick={() => {
                                if (wordSelected) {
                                    wordSelected.uppercase = false;
                                }
                            }}
                            >a<ArrowDownIcon
                                width="12px"
                                height="12px"
                                color={wordSelected?.uppercase === false
                                    ? 'var(--SliderProgressColor)'
                                    : '#6B7280'}
                            ></ArrowDownIcon></button
                        >
                    </div>
                </div>
            </div>
        </div>

        <!-- Text Shadow/Glow Pane -->
        <div class="dy-carousel-item items-center editorPane">
            <div class="flex flex-row items-center">
                <!-- Text Shadow None Toggle -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        textShadowMode = 'none';
                    }}
                >
                    <ImageIcon.TextShadowNone
                        color={textShadowMode == 'none' ? progressColor : unselectedColor}
                    />
                </button>

                <!-- Text shadow toggle -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        textShadowMode = 'shadow-sm';
                    }}
                >
                    <ImageIcon.TextShadow
                        color={textShadowMode == 'shadow-sm' ? progressColor : unselectedColor}
                    />
                </button>

                <!-- Text glow toggle -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        textShadowMode = 'glow';
                    }}
                >
                    <ImageIcon.TextGlow
                        color={textShadowMode == 'glow' ? progressColor : unselectedColor}
                    />
                </button>
            </div>

            <!-- Shadow slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.ResizeArrows color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={textShadowValue}
                        {barColor}
                        {progressColor}
                        min={0}
                        max={20}
                    />
                </div>
            </div>
        </div>

        <!-- Image Editor Pane -->
        <div class="dy-carousel-item items-center editorPane">
            <!-- Image brightness slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.Brightness color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={imageBrightness}
                        {barColor}
                        {progressColor}
                        min={20}
                        max={180}
                    />
                </div>
            </div>

            <!-- Image contrast slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.Contrast color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={imageContrast}
                        {barColor}
                        {progressColor}
                        min={10}
                        max={190}
                    />
                </div>
            </div>

            <!-- Image saturation slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.Saturation color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={imageSaturation}
                        {barColor}
                        {progressColor}
                        min={0}
                        max={200}
                    />
                </div>
            </div>
        </div>

        <!-- Image Blur Pane -->
        <div class="dy-carousel-item items-center editorPane">
            <!-- Image blur slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <ImageIcon.Blur color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider bind:value={imageBlur} {barColor} {progressColor} min={0} max={15} />
                </div>
            </div>
        </div>

        <!-- Reference Formatting Pane -->
        <div class="dy-carousel-item items-center editorPane">
            <div class="flex flex-row items-center">
                <!-- Ref bold button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        refBold = !refBold;
                    }}
                >
                    <ImageIcon.FormatBold color={refBold ? progressColor : unselectedColor} />
                </button>

                <!-- Ref italic button -->
                <button
                    class="dy-btn-sm dy-btn-ghost editorPane_button"
                    onclick={() => {
                        refItalic = !refItalic;
                    }}
                >
                    <ImageIcon.FormatItalic color={refItalic ? progressColor : unselectedColor} />
                </button>
            </div>

            <!-- Reference font size slider -->
            <div class="flex flex-row flex-nowrap items-center editorPane_slider">
                <div style="margin-right: 1rem;">
                    <TextAppearanceIcon color={$monoIconColor} size="1.5rem" />
                </div>
                <div class="grid grid-cols-1" style="width: 100%;">
                    <Slider
                        bind:value={refFontPercent}
                        {barColor}
                        {progressColor}
                        min={50}
                        max={100}
                    />
                </div>
            </div>
        </div>
    </div>

    <div
        style="background-color: {$themeColors[
            'DialogBackgroundColor'
        ]}; flex: 1 1 auto; z-index: 3;"
    ></div>
</div>
{#if downloadProgress > 0}
    <div class="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50">
        <div
            class="bg-base-100 p-6 shadow-xl w-80
              flex flex-col justify-between h-64"
        >
            <div class="flex flex-col gap-1 text-left">
                <p class="text-lg font-bold">{$t['Text_On_Image_Save_Video']}</p>
                <p class="text-sm">{$t['Video_Creating_Video']}</p>
            </div>

            <div class="w-full">
                <progress class="dy-progress w-full" value={downloadProgress} max="100"></progress>
            </div>

            <div class="flex justify-end">
                <button
                    class="dy-btn dy-btn-sm dy-btn-ghost"
                    onclick={() => {
                        downloadProgress = 0;
                        cancelDownload = true;
                    }}>{$t['Button_Cancel']}</button
                >
            </div>
        </div>
    </div>
{/if}

<style>
    #editorTabs::-webkit-scrollbar {
        display: none;
    }

    #editorTabs {
        scrollbar-width: none;
    }

    #editorTabs button {
        height: 2.7rem;
        min-width: var(--tabWidth);
        display: flex;
        justify-content: center;
        align-items: center;
        overflow-x: visible;
    }

    #editorTabs .activeButton {
        border-bottom: 4px solid var(--SliderProgressColor);
    }

    .editorPane {
        flex-direction: column;
        width: 100%;
        overflow-y: auto;
    }

    .editorPane_button {
        background-color: var(--SliderBarColor);
        border-radius: 3px;
        width: fit-content;
        margin: 1rem 0.25rem 0rem 0.25rem;
    }

    .editorPane_slider {
        width: 100%;
        padding: 1rem 1rem 0rem 1rem;
    }

    #image_selector_grid img {
        width: 100%;
        height: var(--imgWidth);
        padding: 0.125rem;
    }
</style>
