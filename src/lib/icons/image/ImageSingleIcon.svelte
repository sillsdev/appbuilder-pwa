<script lang="ts">
    import { iconDefaults, type IconProps } from '../common';

    // From app-builders/source/scripture/app-android-scripture/src/main/res/drawable-xxxhdpi/ic_image_black_24.png
    // Converted with https://vectorizer.ai/
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    version="1.1"
    viewBox="0 0 96 96"
    height={size}
    width={size}
>
    <path
        fill={color}
        d="M 84.00 75.87 A 8.13 8.13 0 0 1 75.87 84.00 L 20.13 84.00 A 8.13 8.13 0 0 1 12.00 75.87 L 12.00 20.13 A 8.13 8.13 0 0 1 20.13 12.00 L 75.87 12.00 A 8.13 8.13 0 0 1 84.00 20.13 L 84.00 75.87 Z M 33.49 54.74 L 20.54 71.19 Q 19.91 72.00 20.94 72.00 L 75.11 72.00 Q 76.09 72.00 75.49 71.22 L 58.59 48.80 A 0.74 0.74 45.4 0 0 57.42 48.79 L 44.85 64.93 A 1.15 1.15 44.2 0 1 43.05 64.95 L 34.61 54.72 A 0.72 0.72 -45.9 0 0 33.49 54.74 Z"
    />
</svg>
