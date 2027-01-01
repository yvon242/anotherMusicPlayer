<script lang="ts">
  interface Props {
    value: number;
    max: number;
    step: number;
    label: string;
    text: string;
    ring?: boolean;
    disabled?: boolean;
    onchange: (value: number) => void;
  }
  let { value, max, step, label, text, ring = false, disabled = false, onchange }: Props = $props();
  const ratio = $derived(max > 0 ? Math.min(1, value / max) : 0);
</script>

<input
  type="range"
  class={{ ring }}
  min="0"
  max={max || 1}
  {step}
  {value}
  {disabled}
  aria-label={label}
  aria-valuetext={text}
  style:--ratio={ratio}
  oninput={(e) => onchange(e.currentTarget.valueAsNumber)}
/>

<style>
  input {
    --fill: calc(7px + (100% - 14px) * var(--ratio));
    appearance: none;
    display: block;
    width: 100%;
    height: 18px;
    margin: 0;
    background: none;
    cursor: pointer;
  }
  input:disabled { cursor: default; }
  input::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 3px;
    background: linear-gradient(90deg, var(--accent) var(--fill), rgb(35 27 26 / 0.78) var(--fill));
  }
  input:disabled::-webkit-slider-runnable-track { background: rgb(35 27 26 / 0.78); }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -4px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
  }
  input.ring::-webkit-slider-thumb { background: radial-gradient(circle, var(--accent) 2.5px, #fff 3.5px); }
  input:disabled::-webkit-slider-thumb { visibility: hidden; }
</style>
