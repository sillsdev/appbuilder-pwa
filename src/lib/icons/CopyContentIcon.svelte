<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    // Content Copy from https://fonts.google.com/icons
    // Filled = 0
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} width={size}
    ><path
        d="M 5,2 Q 4.175,2 3.587,2.587 3,3.175 3,4 V 18 H 5 V 4 H 16 V 2 Z M 9,6 Q 8.175,6 7.588,6.587 7,7.175 7,8 V 20 Q 7,20.825 7.588,21.413 8.175,22 9,22 h 9 q 0.825,0 1.413,-0.587 Q 20,20.825 20,20 V 8 Q 20,7.175 19.413,6.587 18.825,6 18,6 Z m 0,2 h 9 V 20 H 9 Z m 0,0 v 12 z"
    /></svg
>
