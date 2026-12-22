export type CameraAction = 'left'|'right'|'up'|'down'|'pan_left'|'pan_right'|'pan_up'|'pan_down'|'zoom_in'|'zoom_out'|'inscription'|'front'|'side'|'top'|'inside';
export type CameraCommand = {id:number;action:CameraAction};
