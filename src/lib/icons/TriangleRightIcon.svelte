<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    interface Props extends IconProps {
        scale?: number;
    }

    // Arrow Right from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { scale = 1.0, color = $iconDefaults.color }: Props = $props();
</script>

<svg
    fill={color}
    xmlns="http://www.w3.org/2000/svg"
    height={$iconDefaults.size * scale}
    viewBox="0 -960 960 960"
    width={$iconDefaults.size * scale}
>
    <path d="M400-280v-400l200 200-200 200Z" />
</svg>
