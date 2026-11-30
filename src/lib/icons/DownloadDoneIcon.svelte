<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Download Done from https://fonts.google.com/icons
    // Filled = 0
    // Weight = 600
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    height={size}
    viewBox="0 -960 960 960"
    width={size}
    fill={color}
    ><path
        d="M382-318.87 136.35-564.52 212-640.18l170 170 366-366 75.65 75.66L382-318.87ZM180.78-140.78v-106h598.44v106H180.78Z"
    /></svg
>
