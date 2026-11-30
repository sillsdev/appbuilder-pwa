<script lang="ts">
    import { iconDefaults, type IconProps } from '../common';

    // Mute from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} width={size}
    ><path d="M7 15V9h4l5-5v16l-5-5Z" /></svg
>
