<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Border Color from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} width={size}
    ><path
        d="M2 24v-4h20v4Zm2-6v-3.75l9.05-9.05 3.75 3.75L7.75 18ZM17.925 7.85l-3.75-3.75 1.8-1.8q.275-.3.7-.288.425.013.7.288l2.35 2.35q.275.275.275.688 0 .412-.275.712Z"
    /></svg
>
