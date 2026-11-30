<script lang="ts">
    import { iconDefaults, type IconProps } from '../common';

    // From app-builders/source/scripture/app-android-scripture/src/main/res/drawable-xhdpi/ic_text_width_black.png
    // Converted with https://vectorizer.ai/
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    version="1.1"
    viewBox="0 0 48 48"
    height={size}
    width={size}
>
    <rect
        fill={color}
        x="-20.00"
        y="-2.00"
        width="40.00"
        height="4.00"
        rx="0.96"
        transform="translate(24.02,9.00) rotate(0.0)"
    />
    <rect
        fill={color}
        x="-20.00"
        y="-2.00"
        width="40.00"
        height="4.00"
        rx="0.52"
        transform="translate(24.01,22.00) rotate(0.0)"
    />
    <path
        fill={color}
        d="M 13.76 35.62 A 1.13 1.11 -84.8 0 0 14.85 36.95 L 33.23 36.94 A 0.85 0.84 88.7 0 0 34.07 36.05 Q 33.89 31.71 35.06 33.09 Q 35.55 33.67 35.62 33.75 Q 37.86 35.99 40.37 38.49 A 0.90 0.90 48.0 0 1 40.30 39.83 Q 37.68 41.92 35.57 44.56 Q 33.74 46.85 34.08 42.45 A 1.30 1.29 -87.7 0 0 32.80 41.05 L 14.87 41.05 A 1.14 1.13 84.8 0 0 13.77 42.38 Q 14.47 46.46 12.85 44.90 Q 10.44 42.56 7.64 39.76 A 1.07 1.07 0.0 0 1 7.64 38.24 Q 10.50 35.37 13.02 33.02 Q 14.46 31.68 13.76 35.62 Z"
    />
</svg>
