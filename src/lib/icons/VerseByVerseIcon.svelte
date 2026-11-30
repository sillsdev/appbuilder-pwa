<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    let { color = 'currentColor', size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} viewBox="0 0 24 24" width={size}
    ><path d="M0 0h24v24H0V0z" fill="none" /><path
        d="M9 18h12v-2H9v2zM3 6v2h18V6H3zm6 7h12v-2H9v2z"
    /></svg
>
