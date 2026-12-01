<script lang="ts">
	import Paper from '#lib/display/Paper.svelte';
	import Stepper, { type StepperStep } from '#lib/ui/Stepper.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Textbox from '#lib/form/Textbox.svelte';
	import Checkbox from '#lib/form/Checkbox.svelte';
	import TextArea from '#lib/form/TextArea.svelte';
	import { iconCreditCard, iconMail, iconSettings, iconUser } from '#lib/icon/index.js';

	// ---- Checkout wizard ----
	const checkoutSteps: StepperStep[] = [
		{ value: 'account', label: 'Account' },
		{ value: 'shipping', label: 'Shipping' },
		{ value: 'payment', label: 'Payment' },
		{ value: 'review', label: 'Review' }
	];
	let checkoutStep = $state('account');
	let checkoutDone = $state(false);
	let name = $state('');
	let email = $state('');
	let address = $state('');
	let card = $state('');
	let showErrors = $state(false);

	const stepValid: Record<string, () => boolean> = {
		account: () => name.trim() !== '' && email.includes('@'),
		shipping: () => address.trim() !== '',
		payment: () => card.replace(/\s/g, '').length >= 12,
		review: () => true
	};

	function tryNext(value: string, next: () => void) {
		if (!stepValid[value]()) {
			showErrors = true;
			return;
		}
		showErrors = false;
		next();
	}

	function resetCheckout() {
		name = email = address = card = '';
		showErrors = false;
		checkoutDone = false;
		checkoutStep = 'account';
	}

	// ---- Vertical ----
	const setupSteps: StepperStep[] = [
		{ value: 'workspace', label: 'Create a workspace', description: 'Name and region' },
		{ value: 'invite', label: 'Invite your team', description: 'Optional' },
		{ value: 'connect', label: 'Connect a repository', description: 'GitHub or GitLab' },
		{ value: 'launch', label: 'Launch', description: 'Review and go live' }
	];
	let setupStep = $state('workspace');

	// ---- Display-only ----
	const progressSteps: StepperStep[] = [
		{ value: 'submitted', label: 'Submitted' },
		{ value: 'review', label: 'In review' },
		{ value: 'approved', label: 'Approved' },
		{ value: 'published', label: 'Published' }
	];

	// ---- Non-linear ----
	const settingsSteps: StepperStep[] = [
		{ value: 'profile', label: 'Profile', description: 'Complete' },
		{ value: 'billing', label: 'Billing', description: 'Card declined', error: true },
		{ value: 'sso', label: 'Single sign-on', description: 'Enterprise plan only', disabled: true },
		{ value: 'notifications', label: 'Notifications' }
	];
	let settingsStep = $state('notifications');

	// ---- Icons ----
	const iconSteps: StepperStep[] = [
		{ value: 'profile', label: 'Profile', icon: iconUser },
		{ value: 'contact', label: 'Contact', icon: iconMail },
		{ value: 'billing', label: 'Billing', icon: iconCreditCard },
		{ value: 'preferences', label: 'Preferences', icon: iconSettings }
	];

	// ---- External controls ----
	const draftSteps: StepperStep[] = [
		{ value: 'outline', label: 'Outline' },
		{ value: 'draft', label: 'Draft' },
		{ value: 'edit', label: 'Edit' }
	];
	let draftStepper: ReturnType<typeof Stepper> | undefined = $state();
	let draftStep = $state('outline');
	let draftNotes = $state<Record<string, string>>({ outline: '', draft: '', edit: '' });
	let changeLog = $state<string[]>([]);
	let freeNavigation = $state(false);

	function logChange(value: string) {
		changeLog = [`${new Date().toLocaleTimeString()}: ${value}`, ...changeLog.slice(0, 4)];
	}
</script>

<div class="page-header">
	<h1>Stepper</h1>
	<p>Guides users through a multi-step process and shows how far along they are.</p>
</div>

<div class="vstack">
	<Paper title="Basic Usage">
		<p class="hint">
			Steps are linear by default: users can click back to earlier steps but can't skip ahead. The <code>
				panel
			</code>
			snippet receives <code>next</code> / <code>prev</code> for navigation buttons, so validation stays
			in your code.
		</p>
		<Stepper
			steps={checkoutSteps}
			bind:activeStep={checkoutStep}
			completed={checkoutDone}
			ariaLabel="Checkout"
		>
			{#snippet panel({ step, first, last, next, prev })}
				{#if checkoutDone}
					<div class="done">
						<p>Order placed. A confirmation is on its way to {email}.</p>
						<Button variant="primary-outline" onclick={resetCheckout}>Start again</Button>
					</div>
				{:else}
					<div class="form-grid">
						{#if step.value === 'account'}
							<Textbox
								label="Full name"
								bind:value={name}
								required
								showError={showErrors && !name.trim()}
								errorText="Enter your name"
							/>
							<Textbox
								label="Email"
								type="email"
								bind:value={email}
								required
								showError={showErrors && !email.includes('@')}
								errorText="Enter a valid email address"
							/>
						{:else if step.value === 'shipping'}
							<Textbox
								label="Street address"
								bind:value={address}
								required
								showError={showErrors && !address.trim()}
								errorText="Enter a delivery address"
							/>
						{:else if step.value === 'payment'}
							<Textbox
								label="Card number"
								bind:value={card}
								required
								placeholder="4242 4242 4242 4242"
								showError={showErrors && !stepValid.payment()}
								errorText="Enter at least 12 digits"
							/>
						{:else}
							<dl class="summary">
								<dt>Name</dt>
								<dd>{name}</dd>
								<dt>Email</dt>
								<dd>{email}</dd>
								<dt>Ship to</dt>
								<dd>{address}</dd>
								<dt>Card</dt>
								<dd>•••• {card.replace(/\s/g, '').slice(-4)}</dd>
							</dl>
						{/if}
					</div>
					<div class="actions">
						<Button variant="secondary-subtle" disabled={first} onclick={prev}>Back</Button>
						{#if last}
							<Button variant="primary" onclick={() => (checkoutDone = true)}>Place order</Button>
						{:else}
							<Button variant="primary" onclick={() => tryNext(step.value, next)}>Next</Button>
						{/if}
					</div>
				{/if}
			{/snippet}
		</Stepper>
	</Paper>

	<Paper title="Vertical">
		<p class="hint">
			Vertical steppers render the panel under the active step, which suits narrow layouts and long
			labels.
		</p>
		<Stepper steps={setupSteps} bind:activeStep={setupStep} orientation="vertical">
			{#snippet panel({ step, first, last, next, prev })}
				<p class="panel-text">Settings for “{step.label}” go here.</p>
				<div class="actions start">
					{#if !first}
						<Button variant="secondary-subtle" size="sm" onclick={prev}>Back</Button>
					{/if}
					<Button variant="primary" size="sm" disabled={last} onclick={next}>Continue</Button>
				</div>
			{/snippet}
		</Stepper>
	</Paper>

	<Paper title="Variants">
		<p class="hint">
			With <code>clickable={'{false}'}</code> the stepper is a read-only progress display.
		</p>
		<div class="stack">
			<div>
				<h4>Primary</h4>
				<Stepper steps={progressSteps} activeStep="approved" clickable={false} />
			</div>
			<div>
				<h4>Accent</h4>
				<Stepper steps={progressSteps} activeStep="approved" variant="accent" clickable={false} />
			</div>
			<div>
				<h4>Tertiary</h4>
				<Stepper steps={progressSteps} activeStep="approved" variant="tertiary" clickable={false} />
			</div>
			<div>
				<h4>All complete</h4>
				<Stepper steps={progressSteps} activeStep="published" completed clickable={false} />
			</div>
		</div>
	</Paper>

	<Paper title="Sizes">
		<div class="stack">
			<div>
				<h4>Small</h4>
				<Stepper steps={progressSteps} activeStep="review" size="sm" />
			</div>
			<div>
				<h4>Medium</h4>
				<Stepper steps={progressSteps} activeStep="review" />
			</div>
		</div>
	</Paper>

	<Paper title="Non-linear, Errors and Disabled Steps">
		<p class="hint">
			<code>linear={'{false}'}</code> lets users click any step. Steps can be flagged with
			<code>error</code> or <code>disabled</code>.
		</p>
		<div class="stack">
			<Stepper steps={settingsSteps} bind:activeStep={settingsStep} linear={false} />
			<Stepper
				steps={settingsSteps}
				bind:activeStep={settingsStep}
				linear={false}
				orientation="vertical"
				size="sm"
			/>
		</div>
		<p class="hint">Active step: <code>{settingsStep}</code></p>
	</Paper>

	<Paper title="Custom Icons">
		<Stepper steps={iconSteps} activeStep="billing" />
	</Paper>

	<Paper title="External Controls and renderHidden">
		<p class="hint">
			Use <code>bind:this</code> to call <code>next()</code>, <code>prev()</code> and
			<code>goTo()</code> from outside. With <code>renderHidden</code>, every panel stays in the
			page, so the notes below keep their text and can be found with find-in-page.
		</p>
		<div class="options-row">
			<Checkbox bind:checked={freeNavigation} label="Free navigation (linear = false)" />
		</div>
		<Stepper
			bind:this={draftStepper}
			steps={draftSteps}
			bind:activeStep={draftStep}
			linear={!freeNavigation}
			renderHidden
			onchange={logChange}
		>
			{#snippet panel({ step })}
				<TextArea label="{step.label} notes" bind:value={draftNotes[step.value]} />
			{/snippet}
		</Stepper>
		<div class="actions start">
			<Button variant="secondary-subtle" onclick={() => draftStepper?.prev()}>Previous</Button>
			<Button variant="primary" onclick={() => draftStepper?.next()}>Next</Button>
			<Button variant="secondary-subtle" onclick={() => draftStepper?.goTo('outline')}>
				Back to outline
			</Button>
		</div>
		{#if changeLog.length > 0}
			<ul class="log">
				{#each changeLog as entry}
					<li>{entry}</li>
				{/each}
			</ul>
		{/if}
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
		color: var(--label-color);
		margin: 0;
	}

	.hint {
		margin: 0 0 1rem 0;
		color: var(--label-color);
	}

	.hint:last-child {
		margin: 1rem 0 0 0;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.stack h4 {
		margin: 0 0 0.5rem 0;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--label-color);
	}

	.form-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 1rem;
	}

	.summary {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.375rem 1rem;
		margin: 0;
	}

	.summary dt {
		color: var(--label-color);
	}

	.summary dd {
		margin: 0;
	}

	.actions {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}

	.actions.start {
		justify-content: flex-start;
		margin-top: 0.75rem;
	}

	.done {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.done p,
	.panel-text {
		margin: 0;
	}

	.options-row {
		margin-bottom: 1rem;
	}

	.log {
		margin: 1rem 0 0 0;
		padding-left: 1.25rem;
		font-size: 0.8125rem;
		color: var(--label-color);
	}
</style>
