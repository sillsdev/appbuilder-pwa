<script lang="ts">
    import config from '$assets/config';
    import { AudioIcon } from '$lib/icons';
    import { iconDefaults, type IconProps } from '$lib/icons/common';

    const icons = {
        arrow: {
            play: AudioIcon.Play,
            pause: AudioIcon.Pause
        },

        'outline-circle': {
            play: AudioIcon.PlayOutlineCircle,
            pause: AudioIcon.PauseOutlineCircle
        },

        'filled-circle': {
            play: AudioIcon.PlayFillCircle,
            pause: AudioIcon.PauseFillCircle
        }
    };

    interface Props extends IconProps {
        state: 'play' | 'pause';
        onclick: () => any;
    }
    let {
        color = $iconDefaults.color,
        size: _size = $iconDefaults.size,
        state,
        onclick
    }: Props = $props();

    const size = $derived(
        config.mainFeatures['audio-play-button-size'] === 'normal' ? _size : Number(_size) * 2
    );
    const style = config.mainFeatures['audio-play-button-style'] as keyof typeof icons;
    const icon_style = icons[style];
    const Icon = $derived(icon_style[state]);
</script>

<button class="audio-control-buttons" {onclick}>
    <Icon {color} {size} />
</button>
