<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Check from https://fonts.google.com/icons
    // Filled = 0
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg
    fill={color}
    xmlns="http://www.w3.org/2000/svg"
    height={size}
    width={size}
    viewBox="0 -960 960 960"
>
    <path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z" />
</svg>
