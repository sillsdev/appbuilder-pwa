<script lang="ts">
    import { iconDefaults, type IconProps } from './common';

    interface Props extends IconProps {
        style?: string;
    }

    // Calendar Month from https://fonts.google.com/icons
    // Filled = 1
    // Weight = 400
    // Grade = 0
    // Optical size = 24px
    let { color = $iconDefaults.color, size = $iconDefaults.size, style = '' }: Props = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    enable-background="new 0 0 24 24"
    height="24px"
    viewBox="0 0 24 24"
    width="24px"
    fill={color}
    {style}
    ><g><rect fill="none" height={size} width={size} /></g><g
        ><path
            d="M19,4h-1V2h-2v2H8V2H6v2H5C3.89,4,3.01,4.9,3.01,6L3,20c0,1.1,0.89,2,2,2h14c1.1,0,2-0.9,2-2V6C21,4.9,20.1,4,19,4z M19,20 H5V10h14V20z M9,14H7v-2h2V14z M13,14h-2v-2h2V14z M17,14h-2v-2h2V14z M9,18H7v-2h2V18z M13,18h-2v-2h2V18z M17,18h-2v-2h2V18z"
        /></g
    ></svg
>
