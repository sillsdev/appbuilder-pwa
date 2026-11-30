<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Arrow Drop Down from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} width={size}
    ><path d="m12 15-5-5h10Z" /></svg
>
