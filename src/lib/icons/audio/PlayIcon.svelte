<script lang="ts">
    import { iconDefaults, type IconProps } from '../common';

    // Play from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height={size} width={size}
    ><path d="M8 19V5l11 7Z" /></svg
>
