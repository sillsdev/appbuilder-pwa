<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    let { color = 'currentColor', size = $iconDefaults.size }: IconProps = $props();
</script>

<svg fill={color} xmlns="http://www.w3.org/2000/svg" height={size} viewBox="0 0 24 24" width={size}
    ><path d="M0 0h24v24H0z" fill="none" /><path
        d="M14 17H4v2h10v-2zm6-8H4v2h16V9zM4 15h16v-2H4v2zM4 5v2h16V5H4z"
    /></svg
>
