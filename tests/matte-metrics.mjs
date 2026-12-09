export function scoreMatte(predicted, reference, threshold = 128) {
  if (predicted.length !== reference.length || !reference.length) {
    throw new Error('Matte comparison requires matching non-empty alpha planes.');
  }
  let absoluteError = 0;
  let intersection = 0;
  let union = 0;
  let transitionError = 0;
  let transitionCount = 0;
  for (let i = 0; i < reference.length; i++) {
    const wanted = reference[i];
    const actual = predicted[i];
    const error = Math.abs(wanted - actual) / 255;
    absoluteError += error;
    if (wanted >= threshold && actual >= threshold) intersection++;
    if (wanted >= threshold || actual >= threshold) union++;
    if (wanted > 0 && wanted < 255) {
      transitionError += error;
      transitionCount++;
    }
  }
  return {
    meanAbsoluteAlphaError: absoluteError / reference.length,
    foregroundIoU: union ? intersection / union : 1,
    referenceTransitionMeanError: transitionCount ? transitionError / transitionCount : null,
  };
}
