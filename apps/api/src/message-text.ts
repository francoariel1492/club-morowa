export const footer =
  " Si no querés recibir más mensajes del Club, desactivalos en Mi perfil > Mensajes o respondé BAJA.";

export const promotionalTemplate = (key: string) =>
  !["welcome", "purchaseApproved", "purchaseRejected", "recovery", "invite", "teamActivation"].includes(key);
