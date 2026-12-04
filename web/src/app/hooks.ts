import { useDispatch, useSelector } from 'react-redux'
import type { AppDispatch, EstadoRaiz } from './almacen'

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<EstadoRaiz>()
