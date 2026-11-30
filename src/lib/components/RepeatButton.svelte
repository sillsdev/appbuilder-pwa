<script lang="ts">
    import { AudioIcon } from '$lib/icons';
    import { iconDefaults, type IconProps } from '$lib/icons/common';
    import type { Component } from 'svelte';

    interface Props extends IconProps {
        onclick: () => any;
        state: 'repeatPage' | 'repeatSelection' | 'continue' | 'stop';
    }

    let {
        color = $iconDefaults.color,
        size = $iconDefaults.size,
        onclick,
        state = 'stop'
    }: Props = $props();

    const state_map: Record<string, Component<IconProps>> = {
        repeatPage: AudioIcon.Repeat,
        repeatSelection: AudioIcon.RepeatOne,
        continue: AudioIcon.RepeatOff,
        stop: AudioIcon.RepeatOffStop
    };

    const Icon = $derived(state_map[state]);
</script>

<button {onclick}>
    <Icon {color} {size} />
</button>
