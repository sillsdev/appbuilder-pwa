<script lang="ts">
    // From the native Dictionary App Builder app (ic_swap_sides_black_24)
    let { color = 'black', size = 24 } = $props();
</script>

<svg
    fill={color}
    xmlns="http://www.w3.org/2000/svg"
    height={size}
    width={size}
    viewBox="0 0 960 960"
    aria-hidden="true"
>
    <path
        d="M280,840L80,640L280,440L337,496L233,600L840,600L840,680L233,680L337,784L280,840ZM680,520L623,464L727,360L120,360L120,280L727,280L623,176L680,120L880,320L680,520Z"
    />
</svg>
