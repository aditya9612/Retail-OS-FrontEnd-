import { createActionButton } from './createActionButton';

export const CreateOrderButton = createActionButton('createOrder');
export const ConfirmOrderButton = createActionButton('confirmOrder');
export const ProcessOrderButton = createActionButton('processOrder');
export const FulfilOrderButton = createActionButton('fulfilOrder');
export const DispatchButton = createActionButton('dispatch');
export const DispatchOrderButton = DispatchButton;
export const ShipButton = createActionButton('ship');
export const ShipOrderButton = ShipButton;
export const TrackButton = createActionButton('track');
export const TrackOrderButton = TrackButton;
export const DeliverButton = createActionButton('deliver');
export const DeliverOrderButton = DeliverButton;
export const CancelOrderButton = createActionButton('cancelOrder');
export const ReturnButton = createActionButton('returnOrder');
export const ReturnOrderButton = ReturnButton;
export const ReorderButton = createActionButton('reorder');
