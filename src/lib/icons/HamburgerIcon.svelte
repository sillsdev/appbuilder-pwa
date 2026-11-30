<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Hamburger from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} width={size}
    ><path d="M3 18v-2h18v2Zm0-5v-2h18v2Zm0-5V6h18v2Z" /></svg
>
