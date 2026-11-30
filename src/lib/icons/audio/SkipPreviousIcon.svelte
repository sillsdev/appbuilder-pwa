<script lang="ts">
    import { iconDefaults, type IconProps } from '../common';

    // Skip Previous from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} width={size}
    ><path d="M5.5 18V6h2v12Zm13 0-9-6 9-6Z" /></svg
>
