<script lang="ts">
	import Paper from '#lib/display/Paper.svelte';
	import Number from '#lib/form/Number.svelte';

	let basicValue: number | undefined = $state(undefined);
	let minMaxValue: number | undefined = $state(50);
	let stepValue: number | undefined = $state(0);
	let requiredValue: number | undefined = $state(undefined);
	let disabledValue: number | undefined = $state(123);
	let errorValue: number | undefined = $state(undefined);
	let feeValue: number | undefined = $state(14580.456);
	let rateValue: number | undefined = $state(0.125);
	let neverValue: number | undefined = $state(150);
	let quantityValue: number | undefined = $state(undefined);
</script>

<div class="page-header">
	<h1>Number</h1>
	<p>Numeric input component with validation and constraints.</p>
</div>

<div class="vstack">
	<Paper title="Basic Usage">
		<div class="form-grid">
			<Number label="Basic number input" placeholder="Enter a number..." bind:value={basicValue} />
			<p>Value: {basicValue ?? 'undefined'}</p>
		</div>
	</Paper>

	<Paper title="Constraints">
		<div class="form-grid">
			<Number
				label="Min/Max (10-100)"
				min={10}
				max={100}
				placeholder="Between 10 and 100"
				bind:value={minMaxValue}
			/>
			<Number
				label="Step increment (0.5)"
				step={0.5}
				placeholder="Increments of 0.5"
				bind:value={stepValue}
			/>
		</div>
	</Paper>

	<Paper title="States">
		<div class="form-grid">
			<Number
				label="Required field"
				required={true}
				placeholder="This field is required"
				bind:value={requiredValue}
			/>
			<Number label="Disabled" disabled bind:value={disabledValue} />
			<Number label="Read-only" readonly value={42} />
			<Number
				label="With error"
				showError
				errorText="Please enter a valid number"
				placeholder="Error state"
				bind:value={errorValue}
			/>
		</div>
	</Paper>

	<Paper title="Formatting">
		<div class="form-grid">
			<div>
				<Number
					label="Fee (AUD, whole dollars shown)"
					locale="en-AU"
					format={{ style: 'currency', currency: 'AUD', maximumFractionDigits: 0 }}
					min={0}
					bind:value={feeValue}
				/>
				<p>Value (unrounded): {feeValue ?? 'undefined'}</p>
			</div>
			<div>
				<Number
					label="Rate"
					format={{ style: 'percent', maximumFractionDigits: 2 }}
					step={0.005}
					bind:value={rateValue}
				/>
				<p>Value: {rateValue ?? 'undefined'}</p>
			</div>
			<div>
				<Number
					label="Not clamped (0-100)"
					min={0}
					max={100}
					clamp="never"
					format={{ maximumFractionDigits: 2 }}
					bind:value={neverValue}
				/>
				<p>Value is kept and reported: {neverValue ?? 'undefined'}</p>
			</div>
		</div>
	</Paper>

	<Paper title="Without a visible label">
		<div class="form-grid">
			<div>
				<!-- aria-* attributes are passed to the input; the error text is added to its description -->
				<Number
					aria-label="Quantity"
					aria-describedby="number-quantity-hint"
					min={1}
					showError={quantityValue == null}
					errorText="Enter a quantity"
					bind:value={quantityValue}
				/>
				<p id="number-quantity-hint">Named with aria-label, as TimePicker does.</p>
			</div>
		</div>
	</Paper>

	<Paper title="Events">
		<div class="form-grid">
			<Number
				label="With change handler"
				placeholder="Watch console for changes"
				onchange={(e) => console.log('Number changed:', e)}
				oninput={(e) => console.log('Number input:', e)}
			/>
			<Number
				label="Enter key handler"
				placeholder="Press Enter to log value"
				onenter={(value) => console.log('Enter pressed with value:', value)}
			/>
		</div>
	</Paper>
</div>

<style>
	.page-header {
		margin-bottom: 2rem;
	}

	.page-header h1 {
		font-size: 2rem;
		font-weight: 700;
		margin: 0 0 0.5rem 0;
		color: var(--text-color);
	}

	.page-header p {
		color: var(--text-muted);
		margin: 0;
	}

	.form-grid {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	@media (min-width: 768px) {
		.form-grid {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 1.5rem;
			align-items: start;
		}
	}
</style>
