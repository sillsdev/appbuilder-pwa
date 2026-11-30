<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    interface Props extends IconProps {
        style?: string;
    }

    // info from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size, style = '' }: Props = $props();
</script>

<svg
    fill={color}
    {style}
    xmlns="http://www.w3.org/2000/svg"
    height={size}
    viewBox="0 0 24 24"
    width={size}
    ><path d="M0 0h24v24H0V0z" fill="none" /><path
        d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"
    /></svg
>
