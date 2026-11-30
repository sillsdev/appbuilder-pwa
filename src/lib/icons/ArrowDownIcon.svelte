<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Arrow Downward from https://fonts.google.com/icons
    // Filled = 0
    // Weight = 700
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 -960 960 960"
    height={size}
    width={size}
    fill={color}
    ><path d="M417-834v466L215-570l-89 90 354 354 354-354-89-90-202 202v-466H417Z" /></svg
>
