<script lang="ts">
    import { iconDefaults, type IconProps } from '../common';

    // From app-builders/source/scripture/app-android-scripture/src/main/res/drawable-xxhdpi/ic_contrast_black_24.png
    // Converted with https://vectorizer.ai/
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    version="1.1"
    viewBox="0 0 72 72"
    height={size}
    width={size}
>
    <path
        fill={color}
        d="M 65.95 36.00 A 29.95 29.95 0 0 1 36.00 65.95 A 29.95 29.95 0 0 1 6.05 36.00 A 29.95 29.95 0 0 1 36.00 6.05 A 29.95 29.95 0 0 1 65.95 36.00 Z M 44.02 13.54 Q 40.89 12.26 36.98 11.96 A 0.91 0.91 2.0 0 0 36.00 12.87 L 36.00 58.69 A 1.48 1.48 -5.3 0 0 37.75 60.14 Q 52.02 57.47 57.30 46.68 Q 61.76 37.58 58.55 28.06 Q 55.19 18.08 44.02 13.54 Z"
    />
</svg>
