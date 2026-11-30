<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Arrow Forward from https://fonts.google.com/icons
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
    viewBox="0 96 960 960"
    width={size}><path d="m480 896-57-56 224-224H160v-80h487L423 312l57-56 320 320-320 320Z" /></svg
>
